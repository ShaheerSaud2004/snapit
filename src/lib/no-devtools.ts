// Must be imported before anything from @openuidev/react-lang.
//
// In development that package auto-mounts its Inspect widget with createRoot() on a <div>.
// When that runs before Next hydrates the document, React marks the document as "already
// listening" and the app's own root never gets its event listeners: every click is dead until
// a Fast Refresh. Setting the package's own "already mounted" flag skips the widget.
(globalThis as Record<symbol, unknown>)[Symbol.for("openui.devtools.autoMount")] = true;

export {};
