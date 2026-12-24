import JSZip from 'jszip';
import type { Framework, ProjectFile } from '../types/blueprint';

export async function downloadProjectZip(
  files: ProjectFile[],
  framework: Framework,
  multiTenant: boolean
): Promise<void> {
  const zip = new JSZip();
  const suffix = multiTenant ? '-multitenant' : '';
  const rootName = `catalogo-${framework}-backend${suffix}`;
  const rootFolder = zip.folder(rootName);

  if (!rootFolder) return;

  for (const file of files) {
    rootFolder.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${rootName}.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
