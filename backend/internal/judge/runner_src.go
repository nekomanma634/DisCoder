package judge

const runnerVersion = "v3"

const runnerSourceC = `
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/resource.h>
#include <sys/time.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static void sigchld_handler(int sig) {
    (void)sig;
}

static long long diff_us(struct timespec start, struct timespec end) {
    return (long long)(end.tv_sec - start.tv_sec) * 1000000LL +
           (long long)(end.tv_nsec - start.tv_nsec) / 1000LL;
}

static long read_proc_rss_kb(pid_t pid) {
    char path[64];
    snprintf(path, sizeof(path), "/proc/%d/status", (int)pid);
    FILE *f = fopen(path, "r");
    if (!f) return 0;

    char line[256];
    long rss_kb = 0;
    while (fgets(line, sizeof(line), f)) {
        if (strncmp(line, "VmRSS:", 6) == 0) {
            sscanf(line + 6, "%ld", &rss_kb);
            break;
        }
    }
    fclose(f);
    return rss_kb;
}

int main(int argc, char **argv) {
    if (argc < 6 || strcmp(argv[4], "--") != 0) {
        fprintf(stderr, "{\"status\":\"IE\",\"wall_us\":0,\"cpu_us\":0,\"mem_kb\":0,\"exit_code\":-1,\"signal\":0}\n");
        return 0;
    }

    long long time_limit_ms = atoll(argv[1]);
    long long mem_limit_kb = atoll(argv[2]);
    const char *in_path = argv[3];
    char **cmd_argv = &argv[5];

    if (time_limit_ms <= 0) time_limit_ms = 2000;
    if (mem_limit_kb <= 0) mem_limit_kb = 1024 * 1024;
    long long time_limit_us = time_limit_ms * 1000LL;

    int in_fd = open(in_path, O_RDONLY);
    if (in_fd < 0) {
        fprintf(stderr, "{\"status\":\"IE\",\"wall_us\":0,\"cpu_us\":0,\"mem_kb\":0,\"exit_code\":-1,\"signal\":0}\n");
        return 0;
    }

    int devnull_fd = open("/dev/null", O_WRONLY);
    if (devnull_fd < 0) {
        close(in_fd);
        fprintf(stderr, "{\"status\":\"IE\",\"wall_us\":0,\"cpu_us\":0,\"mem_kb\":0,\"exit_code\":-1,\"signal\":0}\n");
        return 0;
    }

    struct sigaction sa;
    memset(&sa, 0, sizeof(sa));
    sa.sa_handler = sigchld_handler;
    sigemptyset(&sa.sa_mask);
    sigaction(SIGCHLD, &sa, NULL);

    sigset_t mask, oldmask;
    sigemptyset(&mask);
    sigaddset(&mask, SIGCHLD);
    sigprocmask(SIG_BLOCK, &mask, &oldmask);

    struct timespec t_start, t_end;
    clock_gettime(CLOCK_MONOTONIC, &t_start);

    pid_t pid = fork();
    if (pid < 0) {
        close(in_fd);
        close(devnull_fd);
        fprintf(stderr, "{\"status\":\"IE\",\"wall_us\":0,\"cpu_us\":0,\"mem_kb\":0,\"exit_code\":-1,\"signal\":0}\n");
        return 0;
    }

    if (pid == 0) {
        setpgid(0, 0);
        sigprocmask(SIG_SETMASK, &oldmask, NULL);

        dup2(in_fd, STDIN_FILENO);
        dup2(devnull_fd, STDERR_FILENO);
        close(in_fd);
        close(devnull_fd);

        // RLIMIT_AS は JVM / Go 等の仮想メモリ予約で即死するため設定せず、
        // 実メモリ(RSS)を親プロセスの監視 + ru_maxrss で判定する。
        rlim_t cpu_sec = (rlim_t)(((time_limit_ms + 999) / 1000) * 4 + 4);
        struct rlimit rl_cpu = { cpu_sec, cpu_sec + 1 };
        setrlimit(RLIMIT_CPU, &rl_cpu);

        execvp(cmd_argv[0], cmd_argv);
        _exit(127);
    }

    setpgid(pid, pid);
    close(in_fd);
    close(devnull_fd);

    int wstatus = 0;
    struct rusage ru;
    memset(&ru, 0, sizeof(ru));
    int timed_out = 0;
    int mem_exceeded = 0;
    long peak_rss_kb = 0;

    while (1) {
        pid_t r = wait4(pid, &wstatus, WNOHANG, &ru);
        if (r == pid) {
            clock_gettime(CLOCK_MONOTONIC, &t_end);
            break;
        }
        if (r < 0 && errno != EINTR) {
            clock_gettime(CLOCK_MONOTONIC, &t_end);
            break;
        }

        struct timespec now;
        clock_gettime(CLOCK_MONOTONIC, &now);
        long long elapsed_us = diff_us(t_start, now);
        if (elapsed_us >= time_limit_us) {
            timed_out = 1;
            kill(-pid, SIGKILL);
            wait4(pid, &wstatus, 0, &ru);
            clock_gettime(CLOCK_MONOTONIC, &t_end);
            break;
        }

        long cur_rss = read_proc_rss_kb(pid);
        if (cur_rss > peak_rss_kb) peak_rss_kb = cur_rss;
        if (cur_rss > mem_limit_kb) {
            mem_exceeded = 1;
            kill(-pid, SIGKILL);
            wait4(pid, &wstatus, 0, &ru);
            clock_gettime(CLOCK_MONOTONIC, &t_end);
            break;
        }

        long long rem_us = time_limit_us - elapsed_us;
        if (rem_us > 50000LL) rem_us = 50000LL;
        struct timespec wait_ts;
        wait_ts.tv_sec = rem_us / 1000000LL;
        wait_ts.tv_nsec = (rem_us % 1000000LL) * 1000LL;
        sigtimedwait(&mask, NULL, &wait_ts);
    }

    long long wall_us = diff_us(t_start, t_end);
    if (wall_us < 0) wall_us = 0;
    long long cpu_us = (long long)ru.ru_utime.tv_sec * 1000000LL + (long long)ru.ru_utime.tv_usec +
                       (long long)ru.ru_stime.tv_sec * 1000000LL + (long long)ru.ru_stime.tv_usec;
    long mem_kb = ru.ru_maxrss;
    if (peak_rss_kb > mem_kb) mem_kb = peak_rss_kb;

    int exit_code = -1;
    int sig = 0;
    if (WIFEXITED(wstatus)) {
        exit_code = WEXITSTATUS(wstatus);
    } else if (WIFSIGNALED(wstatus)) {
        sig = WTERMSIG(wstatus);
    }

    const char *status_str = "OK";
    if (mem_exceeded) {
        status_str = "MLE";
    } else if (timed_out || wall_us > time_limit_us || sig == SIGXCPU) {
        status_str = "TLE";
    } else if (mem_kb > mem_limit_kb) {
        status_str = "MLE";
    } else if (sig != 0 || exit_code != 0) {
        status_str = "RE";
    }

    fprintf(stderr,
        "{\"status\":\"%s\",\"wall_us\":%lld,\"cpu_us\":%lld,\"mem_kb\":%ld,\"exit_code\":%d,\"signal\":%d}\n",
        status_str, wall_us, cpu_us, mem_kb, exit_code, sig);
    return 0;
}
`
