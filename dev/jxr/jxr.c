/* JPEG XR images stored in Zeiss CZI files: reads the small file header and decodes the picture with jxrlib. Built by build.sh into src/jxr_wasm.js. */
#include "windowsmediaphoto.h"
#include "strcodec.h"

/* memory: handed out in one direction and given back all at once at the next picture */
extern unsigned char __heap_base;
static size_t heap;
void *malloc(size_t n) {
  size_t p = (heap + 15) & ~(size_t)15, end = p + n, have = __builtin_wasm_memory_size(0) * 65536;
  if (end < p) return 0;
  if (end > have && __builtin_wasm_memory_grow(0, (end - have + 65535) / 65536) == (size_t)-1) return 0;
  heap = end; return (void *)p;
}
void *calloc(size_t n, size_t m) { void *p = malloc(n * m); return p ? memset(p, 0, n * m) : 0; }
void free(void *p) {}
void *memset(void *p, int v, size_t n) { return __builtin_memset(p, v, n); }
void *memcpy(void *a, const void *b, size_t n) { return __builtin_memcpy(a, b, n); }
void *memmove(void *a, const void *b, size_t n) { return __builtin_memmove(a, b, n); }
int abs(int v) { return v < 0 ? -v : v; }
char *strstr(const char *a, const char *b) { for (;; a++) { size_t i = 0; while (b[i] && a[i] == b[i]) i++; if (!b[i]) return (char *)a; if (!*a) return 0; } }

/* the stored bytes as a stream; the decoder reads in blocks of fixed size, so what lies past the end is given as zeros */
static const U8 *src; static size_t srcN, srcAt;
static ERR rd(struct WMPStream *s, void *p, size_t n) { size_t k = srcAt < srcN ? srcN - srcAt : 0; if (k > n) k = n; memcpy(p, src + srcAt, k); memset((U8 *)p + k, 0, n - k); srcAt += n; return WMP_errSuccess; }
static ERR sp(struct WMPStream *s, size_t o) { srcAt = o; return WMP_errSuccess; }
static ERR gp(struct WMPStream *s, size_t *o) { *o = srcAt; return WMP_errSuccess; }
static Bool eos(struct WMPStream *s) { return srcAt >= srcN; }
static U32 u16(size_t o) { return o + 2 <= srcN ? src[o] | src[o + 1] << 8 : 0; }
static U32 u32(size_t o) { return o + 4 <= srcN ? u16(o) | u16(o + 2) << 16 : 0; }

static U32 W, H, NC, BITS, BGR; static U8 *out;
__attribute__((export_name("width"))) U32 width(void) { return W; }
__attribute__((export_name("height"))) U32 height(void) { return H; }
__attribute__((export_name("samples"))) U32 samples(void) { return NC; }
__attribute__((export_name("bits"))) U32 bits(void) { return BITS; }
__attribute__((export_name("bgr"))) U32 bgr(void) { return BGR; }
__attribute__((export_name("result"))) U8 *result(void) { return out; }
__attribute__((export_name("input"))) U8 *input(size_t n) { heap = (size_t)&__heap_base; out = 0; srcN = n; src = malloc(n); return (U8 *)src; }

/* 0: decoded; otherwise the step that failed */
__attribute__((export_name("decode"))) int decode(void) {
  static const U8 guid[15] = { 0x24, 0xc3, 0xdd, 0x6f, 0x03, 0x4e, 0xfe, 0x4b, 0xb1, 0x85, 0x3d, 0x77, 0x76, 0x8d, 0xc9 }; /* all pixel formats share these bytes; the last one tells them apart */
  CWMImageInfo I; CWMIStrCodecParam C; CWMImageBufferInfo B; CTXSTRCODEC ctx = 0; struct WMPStream S;
  size_t cut = 0, dir, at = 0, pf = 0, i, stride; U32 turn = 0;
  memset(&I, 0, sizeof I); memset(&C, 0, sizeof C); memset(&B, 0, sizeof B); memset(&S, 0, sizeof S);
  if (!src || srcN < 16 || src[0] != 'I' || src[1] != 'I' || src[2] != 0xbc || src[3] > 1) return 1;
  dir = u32(4); if (dir > srcN - 2) return 1;
  for (i = 0; i < u16(dir); i++) { size_t e = dir + 2 + 12 * i; U32 tag = u16(e), v = u32(e + 8); if (e + 12 > srcN) return 1; if (tag == 0xbc01) pf = v; else if (tag == 0xbcc0) at = v; else if (tag == 0xbc02) turn = v; }
  if (!pf || !at || turn || pf > srcN - 16 || at >= srcN) return 1;
  for (i = 0; i < 15; i++) if (src[pf + i] != guid[i]) return 2;
  BGR = 0; NC = 1;
  switch (src[pf + 15]) {
    case 0x08: BITS = 8; break; case 0x0b: BITS = 16; break; case 0x11: BITS = 32; break;
    case 0x0c: BITS = 8; NC = 3; BGR = 1; break; case 0x0d: BITS = 8; NC = 3; break; case 0x15: BITS = 16; NC = 3; break;
    default: return 2;
  }
  S.Read = rd; S.SetPos = sp; S.GetPos = gp; S.EOS = eos; srcAt = at; C.pWStream = &S; C.sbSubband = SB_ALL;
  I.cBitsPerUnit = BITS * NC; I.bRGB = !BGR;
  if (ImageStrDecGetInfo(&I, &C) != ICERR_OK) return 3;
  I.oOrientation = O_NONE;
  if (I.cfColorFormat != (NC == 3 ? CF_RGB : Y_ONLY) || I.bdBitDepth != (BITS == 8 ? BD_8 : BITS == 16 ? BD_16 : BD_32F)) return 2;
  W = I.cWidth; H = I.cHeight; if (!W || !H || W > 65535 || H > 65535 || (unsigned long long)W * H * NC * BITS / 8 > 0x7fff0000ull) return 4;
  I.cROIWidth = I.cThumbnailWidth = W; I.cROIHeight = I.cThumbnailHeight = H;
  stride = W * NC * (BITS / 8); out = malloc(stride * H); if (!out) return 5;
  B.pv = out; B.cLine = H; B.cbStride = stride; srcAt = at;
  if (ImageStrDecInit(&I, &C, &ctx) != ICERR_OK) return 6;
  /* one row of 16 x 16 blocks at a time; the first call gives no lines, and lines cut off at the top move the end */
  { size_t rows = (H + 15) / 16 + 1, got; int first = 0; for (i = 0; i < rows; i++) {
    B.uiFirstMBRow = B.uiLastMBRow = i; got = 0;
    if (ImageStrDecDecode(ctx, &B, &got) != ICERR_OK) return 7;
    if (!first && got) { first = 1; cut += 16 - got; rows = (cut + H + 15) / 16 + 1; } else if (!got && i) { cut += 16; rows++; }
  } }
  ImageStrDecTerm(ctx); return srcAt > srcN + 3 * PACKETLENGTH ? 8 : 0; /* 8: the picture is cut off */
}
