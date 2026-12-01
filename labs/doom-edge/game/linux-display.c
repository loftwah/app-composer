/* SPDX-License-Identifier: GPL-2.0-or-later */
#include "doomgeneric.h"
#include "doomkeys.h"
#include "d_loop.h"

enum {
    DOOM_UP = KEY_UPARROW, DOOM_DOWN = KEY_DOWNARROW,
    DOOM_LEFT = KEY_LEFTARROW, DOOM_RIGHT = KEY_RIGHTARROW,
    DOOM_FIRE = KEY_FIRE, DOOM_USE = KEY_USE
};
#undef KEY_TAB
#undef KEY_ENTER
#undef KEY_BACKSPACE
#undef KEY_MINUS
#undef KEY_F1
#undef KEY_F2
#undef KEY_F3
#undef KEY_F4
#undef KEY_F5
#undef KEY_F6
#undef KEY_F7
#undef KEY_F8
#undef KEY_F9
#undef KEY_F10
#undef KEY_F11

#include <fcntl.h>
#include <linux/fb.h>
#include <linux/input.h>
#include <stdio.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <unistd.h>

static int keyboard;
static uint8_t *display;
static size_t stride;
static uint32_t game_time = 1;
static unsigned frames;

void DG_Init(void)
{
    setvbuf(stdout, NULL, _IOLBF, 0);
    int fb = open("/dev/fb0", O_RDWR);
    keyboard = open("/dev/input/event0", O_RDONLY | O_NONBLOCK);
    struct fb_fix_screeninfo fixed;
    struct fb_var_screeninfo mode;
    if (fb < 0 || keyboard < 0 || ioctl(fb, FBIOGET_FSCREENINFO, &fixed) < 0
        || ioctl(fb, FBIOGET_VSCREENINFO, &mode) < 0) {
        perror("open guest framebuffer and keyboard");
        exit(1);
    }
    if (mode.xres != DOOMGENERIC_RESX || mode.yres != DOOMGENERIC_RESY
        || mode.bits_per_pixel != 32 || mode.red.offset != 16 || mode.blue.offset != 0) {
        fprintf(stderr, "Unexpected guest framebuffer %u×%u×%u\n",
                mode.xres, mode.yres, mode.bits_per_pixel);
        exit(1);
    }
    stride = fixed.line_length;
    display = mmap(NULL, fixed.smem_len, PROT_READ | PROT_WRITE, MAP_SHARED, fb, 0);
    if (display == MAP_FAILED) {
        perror("mmap guest framebuffer");
        exit(1);
    }
    printf("DOOM_GUEST_DISPLAY=%ux%u stride=%zu\n", mode.xres, mode.yres, stride);
}

void DG_DrawFrame(void)
{
    for (size_t row = 0; row < DOOMGENERIC_RESY; row++) {
        memcpy(display + row * stride, DG_ScreenBuffer + row * DOOMGENERIC_RESX,
               DOOMGENERIC_RESX * sizeof(*DG_ScreenBuffer));
    }
    if (++frames == 1) puts("DOOM_GUEST_FIRST_DRAW");
}

// The host paces game tics. DOOM's short waits advance its virtual clock,
// including the initial screen wipe, without parking on guest timers.
void DG_SleepMs(uint32_t ms) { game_time += ms; }
uint32_t DG_GetTicksMs(void) { return game_time; }

int DG_GetKey(int *pressed, unsigned char *key)
{
    struct input_event event;
    while (read(keyboard, &event, sizeof(event)) == sizeof(event)) {
        if (event.type != EV_KEY || event.value > 1) continue;
        switch (event.code) {
        case KEY_UP: *key = DOOM_UP; break;
        case KEY_DOWN: *key = DOOM_DOWN; break;
        case KEY_LEFT: *key = DOOM_LEFT; break;
        case KEY_RIGHT: *key = DOOM_RIGHT; break;
        case KEY_LEFTCTRL: *key = DOOM_FIRE; break;
        case KEY_SPACE: *key = DOOM_USE; break;
        default: continue;
        }
        *pressed = event.value;
        if (event.value) printf("DOOM_GUEST_KEY=%u\n", event.code);
        return 1;
    }
    return 0;
}

void DG_SetWindowTitle(const char *title)
{
    printf("DOOM_GUEST_TITLE=%s\n", title);
}

int main(int argc, char **argv)
{
    singletics = true;
    doomgeneric_Create(argc, argv);
    char command;
    while (read(STDIN_FILENO, &command, 1) == 1) {
        if (command != '.') continue;
        game_time += 29;
        doomgeneric_Tick();
    }
    return 0;
}
