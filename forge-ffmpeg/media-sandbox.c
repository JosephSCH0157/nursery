// Linux native-media network boundary. No privileges or namespace setup needed.
// Failure to install the inherited filter must never execute the media tool.
#define _GNU_SOURCE
#include <errno.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/prctl.h>
#include <sys/syscall.h>
#include <linux/audit.h>
#include <linux/filter.h>
#include <linux/seccomp.h>
#if defined(__x86_64__)
#define FORGE_ARCH AUDIT_ARCH_X86_64
#elif defined(__aarch64__)
#define FORGE_ARCH AUDIT_ARCH_AARCH64
#else
#error Unsupported media sandbox architecture
#endif
#define DENY(nr) BPF_JUMP(BPF_JMP|BPF_JEQ|BPF_K,(nr),0,1), BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_ERRNO|EPERM)
int main(int argc,char **argv) {
  if(argc<2) return 64;
  const char *command=NULL;
  if(!strcmp(argv[1],"ffmpeg")) command="/usr/bin/ffmpeg";
  else if(!strcmp(argv[1],"ffprobe")) command="/usr/bin/ffprobe";
  else if(!strcmp(argv[1],"python")) command="/usr/local/bin/python";
  if(!command) return 64;
  struct sock_filter instructions[]={
    BPF_STMT(BPF_LD|BPF_W|BPF_ABS,offsetof(struct seccomp_data,arch)),
    BPF_JUMP(BPF_JMP|BPF_JEQ|BPF_K,FORGE_ARCH,1,0),
    BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_KILL_PROCESS),
    BPF_STMT(BPF_LD|BPF_W|BPF_ABS,offsetof(struct seccomp_data,nr)),
#if defined(__x86_64__)
    // The x32 ABI shares an audit arch but has different syscall numbers.
    BPF_JUMP(BPF_JMP|BPF_JGE|BPF_K,0x40000000,0,1),
    BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_ERRNO|EPERM),
#endif
    DENY(__NR_socket), DENY(__NR_socketpair), DENY(__NR_connect),
    DENY(__NR_bind), DENY(__NR_listen), DENY(__NR_accept), DENY(__NR_accept4),
    DENY(__NR_sendto), DENY(__NR_recvfrom), DENY(__NR_sendmsg), DENY(__NR_recvmsg),
    DENY(__NR_sendmmsg), DENY(__NR_recvmmsg), DENY(__NR_shutdown),
    // Do not permit asynchronous socket operations or stealing another process's FDs.
    DENY(__NR_io_uring_setup), DENY(__NR_io_uring_enter), DENY(__NR_io_uring_register),
    DENY(__NR_pidfd_getfd), DENY(__NR_ptrace),
    BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_ALLOW)
  };
  struct sock_fprog policy={.len=sizeof(instructions)/sizeof(instructions[0]),.filter=instructions};
  if(prctl(PR_SET_NO_NEW_PRIVS,1,0,0,0) || prctl(PR_SET_SECCOMP,SECCOMP_MODE_FILTER,&policy)) {
    fputs("Native media sandbox unavailable.\n",stderr);return 78;
  }
  execv(command,&argv[1]);
  fputs("Native media executable unavailable.\n",stderr);return 78;
}
