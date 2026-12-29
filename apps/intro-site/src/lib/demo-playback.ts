export function shouldAutoplayDemo(options: {
  reduceMotion: boolean;
  userPaused: boolean;
  inView: boolean;
}): boolean {
  return options.inView && !options.reduceMotion && !options.userPaused;
}

export function shouldLoadDemo(inView: boolean): boolean {
  return inView;
}
