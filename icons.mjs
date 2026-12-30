const paths = {
  branch: 'M6 4v12M6 13c0-5 12-1 12-7M3 19a3 3 0 1 1 6 0 3 3 0 0 1-6 0M15 4a3 3 0 1 1 6 0 3 3 0 0 1-6 0',
  plan: 'M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM12 4v4M10 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8.5 13v2m7-2v2M1 13v2m22-2v2',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  spec: 'M8 3h8m-6 0v7l-6 9a1.45 1.45 0 0 0 1.2 2h13.6a1.45 1.45 0 0 0 1.2-2l-6-9V3M7 15h10',
  cube: 'm12 2 9 5v10l-9 5-9-5V7l9-5Zm-9 5 9 5 9-5m-9 5v10m-5-17.3 9 5',
  shield: 'M12 2 3.5 5v6.5c0 4.7 4.2 8.5 8.5 10.5 4.3-2 8.5-5.8 8.5-10.5V5L12 2Zm-4 9.5 2.8 2.8 5.2-5.2',
  reset: 'M4 10a8.5 8.5 0 1 1 1.5 7M4 4v6h6',
  help: 'M2 12a10 10 0 1 0 20 0 10 10 0 0 0-20 0m7-3a3 3 0 1 1 5 2.2c-1 .8-2 1-2 2.8m0 3v.1',
  arrow:'M4 12h16m-6-6 6 6-6 6', close:'m6 6 12 12m0-12L6 18',
  edited:'M4 16 16 4c3-3 7 1 4 4L8 20l-5 1 1-5Zm10-10 4 4',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v1',
  file:'M14 2H5v20h14V7Zm0 0v5h5m-10 6h6m-6 4h4',
  check:'m4 12 5 5L20 6', warn:'m12 3 10 18H2L12 3Zm0 6v5m0 3v.1',
  play:'M6 4v16l13-8L6 4Z', history:'M3 11a9 9 0 1 1 2 7M3 5v6h5m4-4v6l3 2',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'
};

export function icon(name, size = 18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
}
