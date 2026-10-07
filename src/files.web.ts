export async function saveFile(name: string, contents: string, mime: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function pickFile(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.csv,.json,text/csv,application/json';
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.onchange = async () => {
      const file = input.files?.[0]; if (!file) { resolve(null); return; }
      if (file.size > 20000000) { reject(new Error('Please select a file smaller than 20 MB.')); return; }
      try { resolve(await file.text()); } catch (e) { reject(e); }
    }; input.click();
  });
}
