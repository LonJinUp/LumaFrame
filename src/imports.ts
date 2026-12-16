type Entry = { isFile: boolean; isDirectory: boolean; name: string; file: (resolve: (file: File) => void, reject: (error: unknown) => void) => void; createReader: () => { readEntries: (resolve: (entries: Entry[]) => void, reject: (error: unknown) => void) => void } };

export async function droppedFiles(transfer: DataTransfer): Promise<File[]> {
  const items = Array.from(transfer.items);
  const entries = items.map(item => item.webkitGetAsEntry() as unknown as Entry | null);
  if (!entries.some(entry => entry?.isDirectory)) return Array.from(transfer.files);
  const files: File[] = [];
  async function visit(entry: Entry, parent: string) {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => entry.file(resolve, reject));
      Object.defineProperty(file, 'webkitRelativePath', { value: `${parent}${file.name}` }); files.push(file);
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      while (true) {
        const children = await new Promise<Entry[]>((resolve, reject) => reader.readEntries(resolve, reject));
        if (!children.length) break;
        for (const child of children) await visit(child, `${parent}${entry.name}/`);
      }
    }
  }
  for (const entry of entries) if (entry) await visit(entry, '');
  return files;
}
