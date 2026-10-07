import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
export async function saveFile(name: string, contents: string, mime: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true }); file.write(contents);
  if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is unavailable on this device.');
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: 'Export ShiftLedger records' });
}
export async function pickFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  if ((result.assets[0].size ?? 0) > 20000000) throw new Error('Please select a file smaller than 20 MB.');
  return new File(result.assets[0].uri).text();
}
