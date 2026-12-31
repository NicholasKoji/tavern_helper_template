<template>
  <header>
    <div class="cover">
      <Harbor />
      <h1 aria-label="人间修订中">
        <svg viewBox="0 0 275 62" fill="currentColor" aria-hidden="true">
          <!-- 手写刊头 -->
          <path d="M22 5q12 3 9 7C28 30 21 44 0 51Q19 34 22 10zM27 21Q37 37 54 42l-10 7Q33 42 27 24z" />
          <path
            d="M58 5q15 2 10 10-3 3-10-10m-2 10 8 3-2 32-4 3-2-4zm16-6 23-3 4-2 6 5-2 4-1 33q0 6-7 8l-8-9 8 1 1-36-21 2zm-3 10 6 2 10-2 3-2 6 4-2 3-2 16-5 2v-4l-11 1-1 4-5-1zm6 4-1 13 11-1 1-13zM74 29l9-2 2 3-11 1z"
            fill-rule="evenodd"
          />
          <path
            d="M120 4l8 4-7 12 2 3-2 27-4 4-2-8 2-21-9 8Q117 17 120 4m6 12 6 2-2 23-4 3zm14-13 8 3-4 6 9-2 3-2 6 4-10 11 16 4-7 6-13-7q-10 6-17 6l13-9-5-6-7 5zm1 12 7 5 5-7zm6 13 5 3q-7 7-19 8zm5 5 6 3q-9 8-25 10zm5 6 6 4q-13 11-35 10 20-6 29-14"
          />
          <path
            d="M174 4q16 3 12 10-4 4-12-10m-8 19 12-2 4-3 5 4-2 3-2 14 12-6-14 16-6-6 2-4 1-15-9 3zm20-9 27-4 5-4 7 6-3 1-32 4zm13 1 8 2-1 29q0 6-7 8l-10-10 10 1z"
          />
          <path
            fill-rule="evenodd"
            d="M226 15l8 2 12-2V3l9 2-2 9 12-1 3-3 7 5-3 3-3 18-6 1v-4l-10 1-1 16-4 5-3-5 1-15-12 1v3l-5 1zm8 5v13l12-2V18zm19-3v13l10-1 2-13z"
          />
          <path fill="var(--accent)" d="M108 58q53-8 116-5l-13 2 10 1q-51-1-103 6l6-3z" />
        </svg>
      </h1>
      <div class="tools">
        <button
          type="button"
          :aria-expanded="libraryOpen"
          :disabled="busy"
          @click="
            themesOpen = false;
            $emit('toggleLibrary');
          "
        >
          <LibraryBig :size="16" />方案库<span v-if="planCount">{{ planCount }}</span>
        </button>
        <button type="button" aria-label="设置与主题偏好" :aria-expanded="themesOpen" @click="themesOpen = !themesOpen">
          <Palette :size="16" />主题
        </button>
      </div>
    </div>
    <div v-if="themesOpen" class="themes" role="radiogroup" aria-label="界面主题" @keydown.esc="themesOpen = false">
      <label
        v-for="theme in themeOptions"
        :key="theme.id"
        :title="theme.caption"
        :style="{ fontFamily: fonts[theme.id] }"
      >
        <input
          type="radio"
          name="theme"
          :value="theme.id"
          :checked="activeTheme === theme.id"
          @click="
            $emit('selectTheme', theme.id);
            themesOpen = false;
          "
        />{{ theme.name }}
      </label>
    </div>
  </header>
</template>
<script setup lang="ts">
import { ref } from 'vue';
import { LibraryBig, Palette } from '@lucide/vue';
import { themeOptions, type ThemeId } from '../../theme';
import Harbor from './Harbor.vue';
defineProps<{ activeTheme: ThemeId; planCount: number; libraryOpen: boolean; busy: boolean }>();
defineEmits<{ selectTheme: [id: ThemeId]; toggleLibrary: [] }>();
const themesOpen = ref(false);
const fonts = {
  archive: 'Theme Archive Preview',
  astrolabe: 'Theme Astrolabe Preview',
  terminal: 'Theme Terminal Preview',
  neon: 'Theme Neon Preview',
};
</script>
<style scoped>
.cover {
  position: relative;
  isolation: isolate;
  border-radius: 12px 12px 0 0;
  overflow: hidden;
  background: var(--sky);
  padding: 28px var(--pad) 12px;
}
.cover::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, var(--sky) 21%, transparent 60%);
  pointer-events: none;
}
h1,
.tools {
  position: relative;
  z-index: 1;
  width: fit-content;
}
h1 {
  width: min(49%, 265px);
  margin-bottom: 7px;
}
h1 svg {
  display: block;
  width: 100%;
}
.tools {
  display: flex;
  gap: 12px;
}
.tools button {
  padding-inline: 2px;
  color: var(--text);
}
.tools button[aria-expanded='true'],
.tools span {
  color: var(--accent);
}
.tools span {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.themes {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  padding: 6px var(--pad);
  border-bottom: 1px solid var(--rule);
}
.themes label {
  display: flex;
  gap: 8px;
  align-items: center;
  cursor: pointer;
  min-height: 44px;
  font-size: 17px;
}
@media (max-width: 570px) {
  .cover {
    padding: 20px var(--pad) 4px;
  }
  .cover::after {
    background: linear-gradient(90deg, var(--sky) 31%, transparent 69%);
  }
  .themes {
    grid-template-columns: 1fr 1fr;
  }
  h1 {
    margin-bottom: 3px;
    width: 50%;
  }
  .tools {
    gap: 10px;
  }
  .tools button {
    font-size: 13px;
    gap: 4px;
  }
}
@media (max-width: 350px) {
  .cover {
    padding-top: 16px;
  }
  .tools {
    gap: 6px;
  }
  .cover::after {
    background: linear-gradient(90deg, var(--sky) 36%, transparent 64%);
  }
}
</style>
