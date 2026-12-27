// A failure the visitor should read about, in words meant for them.
export class AppError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'AppError';
  }
}
