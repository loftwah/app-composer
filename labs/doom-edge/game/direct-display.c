/* SPDX-License-Identifier: GPL-2.0-or-later */
#include "doomgeneric.h"
#include "doomkeys.h"
#include "d_loop.h"

#include <stdbool.h>
#include <stdio.h>
#include <string.h>

static uint8_t *wad;
static size_t wad_length;
static uint32_t game_time = 1;
static unsigned draw_count;
static bool key_state[256];
static bool delivered[256];

uintptr_t allocate_wad(size_t length)
{
    wad = malloc(length);
    wad_length = wad ? length : 0;
    return (uintptr_t) wad;
}

FILE *__wrap_fopen(const char *path, const char *mode)
{
    if (wad && mode[0] == 'r' && strcmp(path, "freedoom1.wad") == 0) {
        return fmemopen(wad, wad_length, "rb");
    }
    return NULL;
}

void DG_Init(void) {}
void DG_DrawFrame(void) { draw_count++; }
void DG_SetWindowTitle(const char *title) { (void) title; }
void DG_SleepMs(uint32_t ms) { game_time += ms; }
uint32_t DG_GetTicksMs(void) { return game_time; }

int DG_GetKey(int *pressed, unsigned char *key)
{
    for (unsigned i = 0; i < 256; i++) {
        if (delivered[i] != key_state[i]) {
            delivered[i] = key_state[i];
            *pressed = delivered[i];
            *key = i;
            return 1;
        }
    }
    return 0;
}

void direct_key(unsigned code, bool down)
{
    switch (code) {
    case 103: key_state[KEY_UPARROW] = down; break;
    case 108: key_state[KEY_DOWNARROW] = down; break;
    case 105: key_state[KEY_LEFTARROW] = down; break;
    case 106: key_state[KEY_RIGHTARROW] = down; break;
    case 29: key_state[KEY_FIRE] = down; break;
    case 57: key_state[KEY_USE] = down; break;
    }
}

void direct_start(void)
{
    static char *args[] = {
        "doom", "-iwad", "freedoom1.wad", "-warp", "1", "1", "-skill", "2", "-mb", "8",
        "-nosound", "-nomusic", "-config", "doom.cfg", "-extraconfig", "doom-extra.cfg", NULL
    };
    singletics = true;
    doomgeneric_Create(sizeof(args) / sizeof(args[0]) - 1, args);
}

void direct_tick(void)
{
    game_time += 29;
    doomgeneric_Tick();
}

uintptr_t direct_pixels(void) { return draw_count ? (uintptr_t) DG_ScreenBuffer : 0; }

int system(const char *command)
{
    (void) command;
    return -1;
}
