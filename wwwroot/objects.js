const mainPath = 'M10.5 26H16.2Q17 26 17.4 24.8L20.2 16.4Q20.6 15.2 21 16.5L26.9 32.7Q27.3 33.9 27.9 32.8L31 26.9Q31.5 26 32.4 26H37.5';

export function pulseMark(className = '') {
  return `<svg class="pulse-mark ${className}" viewBox="0 0 48 48" aria-hidden="true">
    <rect class="pulse-case" x=".5" y=".5" width="47" height="47" rx="14"/>
    <path d="${mainPath}" class="pulse-base" pathLength="100"/>
    <path d="${mainPath}" class="pulse-sweep" pathLength="100"/></svg>`;
}

const props = {
  apple: '<span class="object-apple"><i></i></span><canvas></canvas>',
  strength: '<span class="object-strength"><i></i><i></i><i></i><i></i><i></i></span>',
  cardio: '<span class="object-cardio"><i class="object-cardio-wave"></i></span>',
  progress: '<span class="object-progress"><i></i><i></i><i></i><i></i></span>',
  wellness: '<span class="object-wellness"><i></i><i></i><i></i></span>',
};

export function trainingObject(type, size = '') {
  return `<span class="training-object ${size}" data-object="${type}" aria-hidden="true">
    <span class="object-orbit"></span><span class="object-shadow"></span>
    <span class="object-body">${props[type]}</span></span>`;
}
