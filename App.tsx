import React, { useState, useCallback } from 'react';
import { Header } from './components/Header';
import { LocalFolderControl } from './components/LocalFolderControl';
import { SegmentedFilesView } from './components/SegmentedFilesView';
import { segmentImage } from './services/geminiService';
import { Category, SegmentedFile, CategoryCounters } from './types';

// Helper to check if a file is an image based on its extension
const isImageFile = (fileName: string): boolean => {
  const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'];
  const extension = fileName.split('.').pop()?.toLowerCase();
  return !!extension && imageExtensions.includes(extension);
};

const App: React.FC = () => {
  const [directoryHandle, setDirectoryHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [segmentedFiles, setSegmentedFiles] = useState<SegmentedFile[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const [categoryCounters, setCategoryCounters] = useState<CategoryCounters>({
    [Category.INVOICE]: 0,
    [Category.RECEIPT]: 0,
    [Category.LETTER]: 0,
    [Category.FORM]: 0,
    [Category.OTHER]: 0,
  });

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve((reader.result as string).split(',')[1]);
      reader.onerror = (error) => reject(error);
    });
  };

  // The main function to select folder, scan, segment, and move files
  const handleSelectAndSegment = useCallback(async () => {
    setIsProcessing(true);
    let currentHandle = directoryHandle;

    // 1. Get Directory Handle if it doesn't exist
    if (!currentHandle) {
      try {
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
        setDirectoryHandle(handle);
        currentHandle = handle;
      } catch (err) {
        console.error("User cancelled folder selection or permission denied.", err);
        setIsProcessing(false);
        return;
      }
    }
    
    try {
      const segmentedDirHandle = await currentHandle.getDirectoryHandle('segmented_images', { create: true });
      let currentCounters = { ...categoryCounters };
      const filesToProcess: FileSystemFileHandle[] = [];

      // 2. Collect all image files to avoid issues with modifying directory while iterating
      for await (const entry of currentHandle.values()) {
        if (entry.kind === 'file' && isImageFile(entry.name)) {
          filesToProcess.push(entry as FileSystemFileHandle);
        }
      }

      if(filesToProcess.length === 0) {
        // You can add a more user-friendly notification here if you like
        console.log("No new image files found to process.");
        setIsProcessing(false);
        return;
      }

      // 3. Process each file
      for (const fileHandle of filesToProcess) {
        try {
          const file = await fileHandle.getFile();
          const base64Image = await fileToBase64(file);
          const { category } = await segmentImage(base64Image);
          
          const newCount = (currentCounters[category] || 0) + 1;
          currentCounters = { ...currentCounters, [category]: newCount };

          const extension = file.name.split('.').pop() || 'jpg';
          const newName = `${category.slice(0, -1)}-${newCount}.${extension}`;
          
          // Add to UI state first
          const newSegmentedFile: SegmentedFile = {
            id: `${fileHandle.name}-${file.lastModified}`,
            originalName: file.name,
            newName,
            category,
            dataUrl: `data:${file.type};base64,${base64Image}`,
          };
          setSegmentedFiles(prev => [newSegmentedFile, ...prev]);

          // 4. Move the file on the user's filesystem
          const newFileHandle = await segmentedDirHandle.getFileHandle(newName, { create: true });
          const writable = await newFileHandle.createWritable();
          await writable.write(file);
          await writable.close();
          await currentHandle.removeEntry(fileHandle.name);

        } catch (error) {
          console.error("Error processing file:", fileHandle.name, error);
          // Don't move the file if an error occurs during segmentation
          continue;
        }
      }
      setCategoryCounters(currentCounters);

    } catch (error) {
        console.error("An error occurred during the segmentation process:", error);
    } finally {
        setIsProcessing(false);
    }
  }, [directoryHandle, categoryCounters]);


  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 font-sans">
      <Header />
      <main className="container mx-auto p-4 md:p-8 flex flex-col space-y-8">
        
        <div className="bg-slate-800/50 p-6 rounded-2xl shadow-lg border border-slate-700">
          <h2 className="text-2xl font-bold text-indigo-400 mb-4 flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" /></svg>
            Local Folder Control
          </h2>
          <LocalFolderControl 
            onSelectAndSegment={handleSelectAndSegment}
            directoryHandle={directoryHandle}
            isProcessing={isProcessing}
          />
        </div>

        <div className="bg-slate-800/50 p-6 rounded-2xl shadow-lg border border-slate-700">
          <h2 className="text-2xl font-bold text-green-400 mb-4 flex items-center">
           <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" transform="translate(0 0)" strokeDasharray="0 0" /><path d="M15 13l-3 3m0 0l-3-3m3 3V7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
            Session's Segmented Images
          </h2>
          <SegmentedFilesView segmentedFiles={segmentedFiles} />
        </div>

      </main>
    </div>
  );
};

export default App;