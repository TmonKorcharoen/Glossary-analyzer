/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { 
  FileText, 
  Upload, 
  Loader2, 
  Plus, 
  Trash2, 
  Download, 
  Search,
  BookOpen,
  Filter,
  ChevronRight,
  FileCode,
  Table as TableIcon,
  File as FileIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { parseFile } from './lib/fileParser';
import { extractGlossary } from './services/gemini';
import { GlossaryEntry } from './types';
import { cn } from './lib/utils';

const hasThai = (text: string) => /[\u0E00-\u0E7F]/.test(text);

export default function App() {
  const [glossary, setGlossary] = useState<GlossaryEntry[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<{ id: string; name: string }[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sortByFrequency, setSortByFrequency] = useState(false);
  const [languageFocus, setLanguageFocus] = useState<'both' | 'en-th' | 'th-en'>('both');
  const [wordLimit, setWordLimit] = useState(20);
  const [showManualForm, setShowManualForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState<GlossaryEntry | null>(null);
  const [manualEntry, setManualEntry] = useState({
    term: '',
    translation: '',
    description: '',
    category: '',
    partOfSpeech: 'Noun'
  });

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;
    
    const file = acceptedFiles[0];
    
    // Handle CSV Import (No API needed)
    if (file.name.endsWith('.csv')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target?.result as string;
        const lines = text.split('\n').slice(1); // Skip header
        const importedEntries: GlossaryEntry[] = lines
          .filter(line => line.trim())
          .map(line => {
            const [term, translation, description, category] = line.split(',').map(s => s.replace(/^"|"$/g, '').trim());
            return {
              id: Math.random().toString(36).substr(2, 9),
              term: term || 'Unknown',
              translation: translation || '',
              description: description || '',
              category: category || 'Imported',
              sourceFile: file.name,
              frequency: 1
            };
          });
        setGlossary(prev => [...prev, ...importedEntries]);
        setUploadedFiles(prev => [...prev, { id: Math.random().toString(36).substr(2, 9), name: file.name }]);
      };
      reader.readAsText(file);
      return;
    }

    // Handle AI Analysis (Requires API)
    setIsAnalyzing(true);
    try {
      const fileId = Math.random().toString(36).substr(2, 9);
      const content = await parseFile(file);
      const result = await extractGlossary(content, '', languageFocus, wordLimit);
      
      const newEntries: GlossaryEntry[] = result.glossary.map(item => ({
        ...item,
        id: Math.random().toString(36).substr(2, 9),
        sourceFile: file.name
      }));
      
      setUploadedFiles(prev => [...prev, { id: fileId, name: file.name }]);
      setGlossary(prev => [...prev, ...newEntries]);
    } catch (error) {
      console.error("Analysis failed:", error);
      alert("AI Analysis failed. Please check your API configuration or use Manual Entry.");
    } finally {
      setIsAnalyzing(false);
    }
  }, [languageFocus, wordLimit]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingEntry) {
      setGlossary(prev => prev.map(e => e.id === editingEntry.id ? { ...editingEntry, ...manualEntry } : e));
      setEditingEntry(null);
    } else {
      const newEntry: GlossaryEntry = {
        ...manualEntry,
        id: Math.random().toString(36).substr(2, 9),
        sourceFile: 'Manual Entry',
        frequency: 1
      };
      setGlossary(prev => [newEntry, ...prev]);
    }
    setManualEntry({ term: '', translation: '', description: '', category: '', partOfSpeech: 'Noun' });
    setShowManualForm(false);
  };

  const startEditing = (entry: GlossaryEntry) => {
    setEditingEntry(entry);
    setManualEntry({
      term: entry.term,
      translation: entry.translation,
      description: entry.description,
      category: entry.category,
      partOfSpeech: entry.partOfSpeech || 'Noun'
    });
    setShowManualForm(true);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop,
    accept: {
      'text/plain': ['.txt'],
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls']
    },
    multiple: false
  } as any);

  const removeEntry = (id: string) => {
    setGlossary(prev => prev.filter(e => e.id !== id));
  };

  const removeFile = (fileName: string) => {
    setUploadedFiles(prev => prev.filter(f => f.name !== fileName));
    setGlossary(prev => prev.filter(e => e.sourceFile !== fileName));
  };

  const exportToCSV = () => {
    const headers = ['Term', 'Translation', 'Description', 'Category'];
    const rows = glossary.map(e => [
      `"${e.term.replace(/"/g, '""')}"`,
      `"${e.translation.replace(/"/g, '""')}"`,
      `"${e.description.replace(/"/g, '""')}"`,
      `"${e.category.replace(/"/g, '""')}"`
    ]);
    const csvContent = [headers, ...rows].map(e => e.join(',')).join('\n');
    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'glossary.csv';
    link.click();
  };

  const categories = Array.from(new Set(glossary.map(e => e.category)));
  
  const filteredGlossary = glossary
    .filter(e => {
      const matchesCategory = !selectedCategory || e.category === selectedCategory;
      
      // Language Focus Filtering
      let matchesLanguage = true;
      if (languageFocus === 'en-th') {
        matchesLanguage = !hasThai(e.term); // Term should be English
      } else if (languageFocus === 'th-en') {
        matchesLanguage = hasThai(e.term); // Term should be Thai
      }

      return matchesCategory && matchesLanguage;
    })
    .sort((a, b) => {
      if (sortByFrequency) {
        return (b.frequency || 0) - (a.frequency || 0);
      }
      return 0; // Default order (as added)
    });

  return (
    <div className="min-h-screen bg-paper text-ink selection:bg-accent/20">
      {/* Navigation Rail / Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-paper/80 backdrop-blur-xl border-b border-ink/5">
        <div className="max-w-[1600px] mx-auto px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-12">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-ink rounded-full flex items-center justify-center text-paper">
                <BookOpen size={20} strokeWidth={1.5} />
              </div>
              <span className="text-2xl font-serif font-medium tracking-tight">Lexicon</span>
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            <button 
              onClick={() => setShowManualForm(true)}
              className="px-6 py-2.5 bg-white border border-ink/5 text-ink rounded-full text-xs font-medium hover:border-accent transition-all duration-300"
            >
              Manual Entry
            </button>
            {glossary.length > 0 && (
              <button 
                onClick={exportToCSV}
                className="flex items-center gap-2 px-6 py-2.5 bg-ink text-paper rounded-full text-xs font-medium hover:bg-accent transition-all duration-300 shadow-lg shadow-ink/10"
              >
                <Download size={14} />
                Export Collection
              </button>
            )}
          </div>
        </div>
      </header>

      <AnimatePresence>
        {showManualForm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowManualForm(false)}
              className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg bg-paper rounded-[2.5rem] p-10 shadow-2xl border border-white/20"
            >
              <h2 className="text-3xl font-serif mb-8">{editingEntry ? 'Edit Entry' : 'Manual Entry'}</h2>
              <form onSubmit={handleManualSubmit} className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-ink/40 uppercase tracking-widest ml-1">Term</label>
                    <input 
                      required
                      value={manualEntry.term}
                      onChange={e => setManualEntry(prev => ({ ...prev, term: e.target.value }))}
                      className="w-full px-5 py-3 bg-white border border-ink/5 rounded-2xl text-sm outline-none focus:ring-1 focus:ring-accent/30"
                      placeholder="e.g. Lexicon"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-ink/40 uppercase tracking-widest ml-1">Translation</label>
                    <input 
                      required
                      value={manualEntry.translation}
                      onChange={e => setManualEntry(prev => ({ ...prev, translation: e.target.value }))}
                      className="w-full px-5 py-3 bg-white border border-ink/5 rounded-2xl text-sm outline-none focus:ring-1 focus:ring-accent/30"
                      placeholder="e.g. พจนานุกรม"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-ink/40 uppercase tracking-widest ml-1">Description</label>
                  <textarea 
                    required
                    value={manualEntry.description}
                    onChange={e => setManualEntry(prev => ({ ...prev, description: e.target.value }))}
                    className="w-full px-5 py-3 bg-white border border-ink/5 rounded-2xl text-sm outline-none focus:ring-1 focus:ring-accent/30 h-24 resize-none"
                    placeholder="Brief definition..."
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-ink/40 uppercase tracking-widest ml-1">Category</label>
                    <input 
                      required
                      value={manualEntry.category}
                      onChange={e => setManualEntry(prev => ({ ...prev, category: e.target.value }))}
                      className="w-full px-5 py-3 bg-white border border-ink/5 rounded-2xl text-sm outline-none focus:ring-1 focus:ring-accent/30"
                      placeholder="General"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-ink/40 uppercase tracking-widest ml-1">Part of Speech</label>
                    <select 
                      value={manualEntry.partOfSpeech}
                      onChange={e => setManualEntry(prev => ({ ...prev, partOfSpeech: e.target.value }))}
                      className="w-full px-5 py-3 bg-white border border-ink/5 rounded-2xl text-sm outline-none focus:ring-1 focus:ring-accent/30 appearance-none"
                    >
                      <option>Noun</option>
                      <option>Verb</option>
                      <option>Adjective</option>
                      <option>Adverb</option>
                    </select>
                  </div>
                </div>
                <div className="flex gap-4 pt-4">
                  <button 
                    type="button"
                    onClick={() => {
                      setShowManualForm(false);
                      setEditingEntry(null);
                      setManualEntry({ term: '', translation: '', description: '', category: '', partOfSpeech: 'Noun' });
                    }}
                    className="flex-1 py-4 bg-ink/5 text-ink rounded-full text-xs font-bold uppercase tracking-widest hover:bg-ink/10 transition-all"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-4 bg-ink text-paper rounded-full text-xs font-bold uppercase tracking-widest hover:bg-accent transition-all shadow-lg shadow-ink/10"
                  >
                    {editingEntry ? 'Save Changes' : 'Add Entry'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <main className="max-w-[1600px] mx-auto px-8 pt-32 pb-20 grid grid-cols-1 lg:grid-cols-12 gap-16">
        {/* Left Sidebar: Controls */}
        <div className="lg:col-span-4 space-y-12">
          <section className="space-y-6">
            <div className="space-y-2">
              <h2 className="text-3xl font-serif leading-tight">Build your <br /><span className="italic text-accent">professional</span> library.</h2>
              <p className="text-sm text-ink/50 font-light max-w-xs">Upload documents to automatically extract and define technical terminology.</p>
            </div>

            <div 
              {...getRootProps()} 
              className={cn(
                "relative group py-10 rounded-3xl flex flex-col items-center justify-center gap-4 transition-all duration-500 cursor-pointer overflow-hidden",
                isDragActive ? "bg-accent/5 scale-[0.98]" : "bg-white border border-ink/5 hover:border-accent/30 hover:shadow-2xl hover:shadow-accent/5"
              )}
            >
              <input {...getInputProps()} />
              
              {/* Decorative elements */}
              <div className="absolute top-0 left-0 w-full h-full opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none">
                <div className="absolute top-4 right-4 w-24 h-24 border-t border-r border-accent/20 rounded-tr-3xl" />
                <div className="absolute bottom-4 left-4 w-24 h-24 border-b border-l border-accent/20 rounded-bl-3xl" />
              </div>

              <div className="relative">
                {isAnalyzing ? (
                  <Loader2 className="animate-spin text-accent" size={40} strokeWidth={1} />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-paper border border-ink/5 flex items-center justify-center text-ink/40 group-hover:text-accent group-hover:scale-110 transition-all duration-500">
                    <Upload size={24} strokeWidth={1.5} />
                  </div>
                )}
              </div>
              
              <div className="text-center space-y-1">
                <p className="text-sm font-medium tracking-tight">Drop your manuscript</p>
                <p className="text-[10px] uppercase tracking-[0.2em] text-ink/30">PDF • DOCX • XLSX • CSV • TXT</p>
              </div>
            </div>

            <div className="space-y-6 pt-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between ml-1">
                  <label className="text-[10px] font-bold text-ink/40 uppercase tracking-[0.15em]">
                    Extraction Mode
                  </label>
                  <span className="text-[9px] font-bold text-accent uppercase tracking-widest">
                    {languageFocus === 'both' ? 'Bilingual' : languageFocus === 'en-th' ? 'EN → TH Only' : 'TH → EN Only'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'both', label: 'Both', icon: 'B' },
                    { id: 'en-th', label: 'EN-TH', icon: 'E' },
                    { id: 'th-en', label: 'TH-EN', icon: 'T' }
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      onClick={() => setLanguageFocus(mode.id as any)}
                      className={cn(
                        "relative py-3 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all border flex flex-col items-center gap-1",
                        languageFocus === mode.id 
                          ? "bg-ink text-paper border-ink shadow-lg shadow-ink/10" 
                          : "bg-white border-ink/5 text-ink/40 hover:border-accent/30"
                      )}
                    >
                      <span>{mode.label}</span>
                      {languageFocus === mode.id && (
                        <motion.div 
                          layoutId="activeMode"
                          className="absolute -bottom-1 w-1 h-1 bg-accent rounded-full"
                        />
                      )}
                    </button>
                  ))}
                </div>
                <p className="text-[9px] text-ink/30 px-1 italic leading-relaxed">
                  {languageFocus === 'en-th' 
                    ? "Extracts only English terms with Thai translations." 
                    : languageFocus === 'th-en' 
                    ? "Extracts only Thai terms with English translations." 
                    : "Extracts both English and Thai terms."}
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between ml-1">
                  <label className="text-[10px] font-bold text-ink/40 uppercase tracking-[0.15em]">
                    Extraction Limit
                  </label>
                  <span className="text-[10px] font-bold text-accent uppercase tracking-widest">
                    {wordLimit} Words
                  </span>
                </div>
                <div className="px-1">
                  <input 
                    type="range" 
                    min="5" 
                    max="100" 
                    step="5"
                    value={wordLimit}
                    onChange={(e) => setWordLimit(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-ink/5 rounded-lg appearance-none cursor-pointer accent-accent"
                  />
                  <div className="flex justify-between mt-2 text-[8px] font-bold text-ink/20 uppercase tracking-tighter">
                    <span>5</span>
                    <span>50</span>
                    <span>100</span>
                  </div>
                </div>
                <p className="text-[9px] text-ink/30 px-1 italic leading-relaxed">
                  Controls the number of terms the AI will attempt to extract from the document.
                </p>
              </div>
            </div>
          </section>

          {uploadedFiles.length > 0 && (
            <section className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-[10px] font-bold text-ink/40 uppercase tracking-[0.15em] flex items-center gap-2">
                  <FileIcon size={12} />
                  Source Documents
                </h2>
              </div>
              <div className="space-y-2">
                <AnimatePresence>
                  {uploadedFiles.map(file => (
                    <motion.div 
                      key={file.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 10 }}
                      className="flex items-center justify-between p-3 bg-white border border-ink/5 rounded-xl group"
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <FileText size={14} className="text-ink/30 shrink-0" />
                        <span className="text-xs text-ink/60 truncate">{file.name}</span>
                      </div>
                      <button 
                        onClick={() => removeFile(file.name)}
                        className="p-1.5 text-ink/20 hover:text-red-400 hover:bg-red-50 rounded-lg transition-all"
                      >
                        <Trash2 size={12} />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </section>
          )}

          {categories.length > 0 && (
            <section className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-[10px] font-bold text-ink/40 uppercase tracking-[0.15em] flex items-center gap-2">
                  <Filter size={12} />
                  Taxonomy
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <button 
                  onClick={() => setSelectedCategory(null)}
                  className={cn(
                    "px-5 py-2 rounded-full text-xs transition-all duration-300",
                    !selectedCategory ? "bg-ink text-paper shadow-lg shadow-ink/10" : "bg-white border border-ink/5 text-ink/60 hover:border-accent/30"
                  )}
                >
                  All Domains
                </button>
                {categories.map(cat => (
                  <button 
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={cn(
                      "px-5 py-2 rounded-full text-xs transition-all duration-300",
                      selectedCategory === cat ? "bg-ink text-paper shadow-lg shadow-ink/10" : "bg-white border border-ink/5 text-ink/60 hover:border-accent/30"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Content: Glossary List */}
        <div className="lg:col-span-8">
          <div className="flex items-end justify-between mb-12 pb-6 border-b border-ink/5">
            <div className="space-y-1">
              <h2 className="text-4xl font-serif italic">The Collection</h2>
              <p className="text-xs text-ink/40 uppercase tracking-widest">{filteredGlossary.length} curated entries</p>
            </div>
            
            <div className="flex items-center gap-4">
              <button 
                onClick={() => setSortByFrequency(!sortByFrequency)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all",
                  sortByFrequency ? "bg-accent text-paper" : "bg-white border border-ink/5 text-ink/40 hover:border-accent/30"
                )}
              >
                Sort by Frequency
              </button>
            </div>
          </div>

          <div className="space-y-8">
            <AnimatePresence mode="popLayout">
              {filteredGlossary.length > 0 ? (
                filteredGlossary.map((entry, index) => (
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    key={entry.id}
                    className="group relative bg-white p-10 rounded-[2.5rem] border border-ink/5 hover:border-accent/20 hover:shadow-[0_40px_80px_-20px_rgba(0,0,0,0.04)] transition-all duration-500"
                  >
                    <div className="flex justify-between items-start mb-8">
                      <div className="space-y-2">
                        <div className="flex items-center gap-4">
                          <h3 className="text-3xl font-serif font-medium text-ink group-hover:text-accent transition-colors duration-500">{entry.term}</h3>
                          <div className="h-px w-8 bg-accent/30" />
                          <span className="text-xl font-light text-ink/60">{entry.translation}</span>
                          <span className={cn(
                            "text-[9px] px-2 py-0.5 rounded-md font-bold tracking-tighter",
                            hasThai(entry.term) ? "bg-blue-50 text-blue-600" : "bg-orange-50 text-orange-600"
                          )}>
                            {hasThai(entry.term) ? "TH → EN" : "EN → TH"}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-accent/60 bg-accent/5 px-3 py-1 rounded-full">
                            {entry.category}
                          </span>
                          {entry.partOfSpeech && (
                            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-ink/40 bg-ink/5 px-3 py-1 rounded-full italic">
                              {entry.partOfSpeech}
                            </span>
                          )}
                          {entry.frequency !== undefined && (
                            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-ink/40 bg-ink/5 px-3 py-1 rounded-full">
                              Freq: {entry.frequency}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all duration-300">
                        <button 
                          onClick={() => startEditing(entry)}
                          className="p-3 text-ink/20 hover:text-accent hover:bg-accent/5 rounded-full transition-all duration-300"
                          title="Edit Entry"
                        >
                          <Plus size={18} strokeWidth={1.5} className="rotate-45" />
                        </button>
                        <button 
                          onClick={() => removeEntry(entry.id)}
                          className="p-3 text-ink/20 hover:text-red-400 hover:bg-red-50 rounded-full transition-all duration-300"
                          title="Remove Entry"
                        >
                          <Trash2 size={18} strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                      <div className="md:col-span-7 space-y-6">
                        <p className="text-base text-ink/70 leading-relaxed font-light">
                          {entry.description}
                        </p>
                        
                        {entry.suggestions && entry.suggestions.length > 0 && (
                          <div className="flex flex-wrap items-center gap-3 pt-2">
                            <span className="text-[9px] font-bold text-ink/30 uppercase tracking-widest">Alternatives</span>
                            {entry.suggestions.map((s, idx) => (
                              <span key={idx} className="text-[11px] px-3 py-1 border border-ink/5 text-ink/50 rounded-full italic">
                                {s}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="md:col-span-5">
                        {entry.context && (
                          <div className="h-full p-6 bg-paper rounded-3xl border border-ink/5 relative overflow-hidden group/context">
                            <div className="absolute top-0 left-0 w-1 h-full bg-accent/20 group-hover/context:bg-accent transition-colors duration-500" />
                            <p className="text-[9px] font-bold text-ink/30 uppercase tracking-widest mb-3">Contextual Reference</p>
                            <p className="text-xs italic text-ink/50 leading-relaxed">
                              "{entry.context}"
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))
              ) : (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="aspect-video bg-white border border-dashed border-ink/10 rounded-[3rem] flex flex-col items-center justify-center text-ink/20"
                >
                  <div className="w-20 h-20 bg-paper rounded-full flex items-center justify-center mb-6">
                    <FileText size={40} strokeWidth={1} />
                  </div>
                  <p className="text-sm font-serif italic">Your library is currently empty.</p>
                  <p className="text-[10px] uppercase tracking-widest mt-2">Upload a document to begin curation</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}
