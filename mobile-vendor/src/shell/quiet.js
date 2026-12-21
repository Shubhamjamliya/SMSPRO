// Release builds print nothing to the device log. Must be the first import of the app.
if (!__DEV__) for (const level of ["log", "info", "debug", "warn", "error", "trace"]) console[level] = () => {};
