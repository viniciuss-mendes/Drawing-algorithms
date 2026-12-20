/** What someone who opens the page for the first time sees: a line halfway through. */
export const FIRST = 'shapes=bresenham_-18_-7_18_9&step=20';

/** Drawings to start from, written as links. */
export const EXAMPLES: readonly { name: string; link: string }[] = [
  {
    // With this slope, every other pixel is a tie: exactly halfway between two rows.
    name: 'Same line, other pixels',
    link: 'shapes=dda_-20_-10_20_10&compare=bresenham',
  },
  {
    name: 'A curve being built',
    link: 'shapes=bezier_-20_-12_-12_16_10_16_20_-10&step=11',
  },
  {
    name: 'Filling a star',
    link: 'shapes=polygon_0_17_10_-14_-16_5_16_5_-10_-14&step=18',
  },
  {
    name: 'Jagged and smooth',
    link: 'shapes=bresenham_-42_4_42_24*wu_-42_-18_42_2',
  },
  {
    name: 'Every direction',
    link:
      'shapes=bresenham_10_0_33_0*bresenham_10_3_32_9*bresenham_9_5_29_16*bresenham_7_7_23_23*' +
      'bresenham_5_9_17_29*bresenham_3_10_9_32*bresenham_0_10_0_33*bresenham_-3_10_-9_32*' +
      'bresenham_-5_9_-16_29*bresenham_-7_7_-23_23*bresenham_-9_5_-29_16*bresenham_-10_3_-32_9*' +
      'bresenham_-10_0_-33_0*bresenham_-10_-3_-32_-9*bresenham_-9_-5_-29_-16*bresenham_-7_-7_-23_-23*' +
      'bresenham_-5_-9_-17_-29*bresenham_-3_-10_-9_-32*bresenham_0_-10_0_-33*bresenham_3_-10_9_-32*' +
      'bresenham_5_-9_17_-29*bresenham_7_-7_23_-23*bresenham_9_-5_29_-17*bresenham_10_-3_32_-9',
  },
  {
    name: 'Clipping',
    link:
      'shapes=dda_-40_-20_40_25*dda_-40_10_40_14*dda_-30_30_-5_-30*dda_5_33_44_-6' +
      '&window=-22_-14_22_14&clipper=cohen',
  },
  {
    name: 'A face',
    link:
      'shapes=circle_0_0_30_0*ellipse_-11_9_-7_15*ellipse_11_9_15_15*circle_-10_8_-9_8*circle_12_8_13_8' +
      '*bresenham_0_5_-4_-5*bresenham_-4_-5_2_-5*bresenham_-15_-12_-8_-18*bresenham_-8_-18_8_-18*bresenham_8_-18_15_-12',
  },
];
