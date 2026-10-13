import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { MAX_IMPORT_BYTES, validateImportText } from './file-limits';
export async function saveFile(name: string, contents: string, mime: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is unavailable on this device.');
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true }); file.write(contents);
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: 'Export ShiftLedger records' });
}
export async function pickFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  const asset = result.assets[0];
  const file = new File(asset.uri);
  if ((asset.size ?? 0) > MAX_IMPORT_BYTES || file.size > MAX_IMPORT_BYTES) throw new Error('Please select a file smaller than 20 MB.');
  return validateImportText(await file.text());
}
