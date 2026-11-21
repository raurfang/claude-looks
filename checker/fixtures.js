// Test fixtures: a fresh minimal valid look and scene on every call, so tests can mutate copies.

export function validLook() {
  return {
    format: 1,
    id: 'test-look',
    author: 'tester',
    name: 'Test Look',
    version: '1.0.0',
    description: 'A minimal look for the checker tests.',
    license: 'CC-BY-4.0',
    tags: ['test'],
    palette: {
      only: 'dark',
      roles: { accent: '#d9722b' },
      dark: { gray: { anchors: { 'surface-0': '#121829', 'text-primary': '#f1ecdf' } } },
    },
    scenes: {
      main: { file: 'scenes/main.svg', alt: 'A dark blue rectangle' },
    },
    backdrop: { scene: 'main', glass: { blur: 0, opacity: 0 } },
    variants: [],
    shader: null,
  }
}

export function validScene() {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="100" height="50" fill="#123456"/></svg>'
}

// A readScene that serves validScene() for every file.
export function sceneReader(scenes = {}) {
  return file => (Object.hasOwn(scenes, file) ? scenes[file] : validScene())
}
