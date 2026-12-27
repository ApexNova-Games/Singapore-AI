// Official Singapore AI brand assets (4th image icon & 5th image ApexNova Games banner)
export const BRAND_ICON_URL =
  '/assets/aistudio/file_000000002004920890e0449a28f79a1e_ed5e0ef3.png';

export const BRAND_BANNER_URL =
  '/assets/aistudio/file_0000000057b49211a1a65925488db60c_793ba038.png';

export function getSingaporeLogoSvg(_prefix = 'sg', roundedClass = 'rounded-2xl'): string {
  return `<img src="${BRAND_ICON_URL}" alt="Singapore AI" class="w-full h-full object-cover ${roundedClass} select-none" draggable="false" />`;
}

export const SINGAPORE_LOGO_SVG = getSingaporeLogoSvg('main', 'rounded-2xl');
