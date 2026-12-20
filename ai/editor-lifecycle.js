/* Monaco 0.52 can reject a documentation request when a suggestion widget is
   disposed during a tab switch. This is an expected cancellation, not a failure.
   Other rejections keep the browser's normal error handling. */
window.addEventListener('unhandledrejection',event=>{
 const error=event.reason;
 if(error instanceof Error&&error.name==='Canceled'&&error.message==='Canceled'&&String(error.stack).includes('/ai/vendor/monaco-editor/'))event.preventDefault();
});
