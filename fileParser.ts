import * as PDFJS from 'pdfjs-dist';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';

// Set worker for PDF.js using a stable version and CDN
const PDF_WORKER_VERSION = '4.4.168';
PDFJS.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDF_WORKER_VERSION}/build/pdf.worker.min.mjs`;

export const parseFile = async (file: File): Promise<string> => {
  const extension = file.name.split('.').pop()?.toLowerCase();

  switch (extension) {
    case 'txt':
      return await file.text();
    
    case 'pdf': {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await PDFJS.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map((item: any) => item.str).join(' ');
          fullText += pageText + '\n';
        }
        return fullText;
      } catch (error: any) {
        console.error("PDF Parsing Error:", error);
        if (error.message?.includes('worker')) {
          throw new Error('PDF worker failed to load. Please check your internet connection or try a different browser.');
        }
        throw new Error(`Failed to parse PDF: ${error.message}`);
      }
    }

    case 'docx': {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return result.value;
    }

    case 'xlsx':
    case 'xls': {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      let fullText = '';
      workbook.SheetNames.forEach(sheetName => {
        const worksheet = workbook.Sheets[sheetName];
        const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        fullText += json.map((row: any) => row.join(' ')).join('\n') + '\n';
      });
      return fullText;
    }

    default:
      throw new Error('Unsupported file format');
  }
};
