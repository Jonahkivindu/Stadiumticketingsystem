export function triggerBlobDownload(blob, filename) {
  if (!(blob instanceof Blob)) {
    throw new Error("The download service did not return a file.");
  }
  if (typeof URL.createObjectURL !== "function") {
    throw new Error("File downloads are not supported in this browser.");
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);

  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
