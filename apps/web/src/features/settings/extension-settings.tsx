export function ExtensionSettings() {
  return (
    <ol className="max-w-lg list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
      <li>Open the browser extension from the toolbar and choose “Connect”.</li>
      <li>Approve the connection on the page that opens; you stay signed in for up to 30 days.</li>
      <li>Select text on any page, right-click and choose “Save to Knowledge Capture”.</li>
      <li>Review the capture and press Save. It appears in All captures with the website’s icon.</li>
      <li>To disconnect, use “Disconnect” in the extension popup; this revokes its session.</li>
    </ol>
  );
}
