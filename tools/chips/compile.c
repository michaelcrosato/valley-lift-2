/*
 * Hands shaders to a graphics driver and lets it print what it makes of them. Run with a stand-in card from setup.sh:
 * nothing is drawn, the driver only compiles.
 *
 *   compile NAME ...    reads NAME.vert and NAME.frag, GLSL ES 3.00 as the browser gets them
 */
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <GLES3/gl32.h>
#include <fcntl.h>
#include <gbm.h>
#include <stdio.h>
#include <stdlib.h>

static char *whole(const char *path) {
  FILE *f = fopen(path, "rb");
  if (!f) { perror(path); exit(1); }
  fseek(f, 0, SEEK_END);
  long n = ftell(f);
  rewind(f);
  char *s = malloc(n + 1);
  if (fread(s, 1, n, f) != (size_t)n) exit(1);
  s[n] = 0;
  fclose(f);
  return s;
}

static int fail(const char *what) {
  printf("FAILED: %s\n", what);
  return 1;
}

int main(int argc, char **argv) {
  int card = open("/dev/dri/renderD128", O_RDWR);
  if (card < 0) return fail("no card");
  struct gbm_device *gbm = gbm_create_device(card);
  if (!gbm) return fail("the driver does not want this card");
  PFNEGLGETPLATFORMDISPLAYEXTPROC display = (PFNEGLGETPLATFORMDISPLAYEXTPROC)eglGetProcAddress("eglGetPlatformDisplayEXT");
  EGLDisplay d = display(EGL_PLATFORM_GBM_MESA, gbm, NULL);
  if (!eglInitialize(d, NULL, NULL)) return fail("no display");
  eglBindAPI(EGL_OPENGL_ES_API);
  const EGLint how[] = {EGL_CONTEXT_MAJOR_VERSION, 3, EGL_CONTEXT_MINOR_VERSION, 2, EGL_NONE};
  EGLContext c = eglCreateContext(d, EGL_NO_CONFIG_KHR, EGL_NO_CONTEXT, how);
  if (c == EGL_NO_CONTEXT || !eglMakeCurrent(d, EGL_NO_SURFACE, EGL_NO_SURFACE, c)) return fail("no context");
  printf("CARD: %s\n", (const char *)glGetString(GL_RENDERER));
  for (int i = 1; i < argc; i++) {
    printf("SHADER: %s\n", argv[i]);
    GLuint program = glCreateProgram();
    char path[4096], log[4096];
    GLint ok;
    for (int k = 0; k < 2; k++) {
      snprintf(path, sizeof path, "%s.%s", argv[i], k ? "frag" : "vert");
      char *text = whole(path);
      const char *lines = text;
      GLuint s = glCreateShader(k ? GL_FRAGMENT_SHADER : GL_VERTEX_SHADER);
      glShaderSource(s, 1, &lines, NULL);
      glCompileShader(s);
      glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
      if (!ok) {
        glGetShaderInfoLog(s, sizeof log, NULL, log);
        printf("FAILED: %s: %s\n", path, log);
      }
      glAttachShader(program, s);
      free(text);
    }
    glLinkProgram(program);
    glGetProgramiv(program, GL_LINK_STATUS, &ok);
    if (!ok) {
      glGetProgramInfoLog(program, sizeof log, NULL, log);
      printf("FAILED: %s: %s\n", argv[i], log);
    }
    fflush(stdout);
  }
  return 0;
}
