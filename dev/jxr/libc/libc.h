/* The few C library functions jxrlib's decoder needs, for a build without a C library. */
#pragma once
#include <stddef.h>
#include <stdint.h>
typedef struct { int none; } FILE;
#define SEEK_SET 0
#define assert(x) ((x) ? (void)0 : __builtin_trap())
void *malloc(size_t n); void *calloc(size_t n, size_t m); void free(void *p);
void *memset(void *p, int v, size_t n); void *memcpy(void *a, const void *b, size_t n); void *memmove(void *a, const void *b, size_t n);
char *strstr(const char *a, const char *b); int abs(int v);
double pow(double a, double b); double sqrt(double a);
#define printf(...) 0
FILE *fopen(const char *a, const char *b); int fclose(FILE *f); int feof(FILE *f); size_t fread(void *p, size_t s, size_t n, FILE *f); size_t fwrite(const void *p, size_t s, size_t n, FILE *f); int fseek(FILE *f, long o, int w); long ftell(FILE *f);
unsigned int _byteswap_ulong(unsigned int bits);
