"use client";

import { useState } from "react";
import { useDropzone } from "react-dropzone";
import { toast } from "sonner";
import { FileText, Download, User, Mail, Phone, Code, Search, X, Filter, Star } from "lucide-react";

interface ResumeData {
  filename: string;
  name: string;
  email: string;
  phone: string;
  skills: string[];
  textPreview: string;
  extractionMethod: string;
  skillMatch?: {
    matchedSkills: string[];
    matchPercentage: number;
  };
}

export default function Home() {
  const [results, setResults] = useState<ResumeData[]>([]);
  const [loading, setLoading] = useState(false);
  const [processingQueue, setProcessingQueue] = useState<File[]>([]);
  const [currentProcessing, setCurrentProcessing] = useState<string>("");
  const [requiredSkills, setRequiredSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState("");
  const [sortByMatch, setSortByMatch] = useState(false);

  const processFile = async (file: File): Promise<ResumeData | null> => {
    const formData = new FormData();
    formData.append("file", file);

    try {
      setCurrentProcessing(file.name);
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        toast.error(`Failed to process ${file.name}`);
        return null;
      }

      const data = await res.json();
      toast.success(`✅ ${file.name} processed successfully!`);
      return data;
    } catch (err) {
      console.error(err);
      toast.error(`❌ Error processing ${file.name}`);
      return null;
    }
  };

  const processQueue = async (files: File[]) => {
    setLoading(true);
    setProcessingQueue(files);
    const newResults: ResumeData[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      toast.info(`Processing ${i + 1}/${files.length}: ${file.name}`);
      
      const result = await processFile(file);
      if (result) {
        newResults.push(result);
      }
    }

    setResults(prev => [...prev, ...newResults]);
    setProcessingQueue([]);
    setCurrentProcessing("");
    setLoading(false);
    
    toast.success(`🎉 Completed processing ${newResults.length} resumes!`);
  };

  const onDrop = async (acceptedFiles: File[]) => {
    const pdfFiles = acceptedFiles.filter(file => file.type === "application/pdf");
    const nonPdfFiles = acceptedFiles.filter(file => file.type !== "application/pdf");

    if (nonPdfFiles.length > 0) {
      toast.error(`${nonPdfFiles.length} non-PDF files were skipped. Only PDF files are allowed.`);
    }

    if (pdfFiles.length === 0) {
      return;
    }

    toast.info(`📋 Queued ${pdfFiles.length} PDF files for processing...`);
    await processQueue(pdfFiles);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: true,
    accept: { "application/pdf": [] },
  });

  const addSkill = () => {
    const skill = skillInput.trim();
    if (skill && !requiredSkills.includes(skill)) {
      setRequiredSkills([...requiredSkills, skill]);
      setSkillInput("");
    }
  };

  const removeSkill = (skillToRemove: string) => {
    setRequiredSkills(requiredSkills.filter(skill => skill !== skillToRemove));
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      addSkill();
    }
  };

  // Calculate skill matches and sort results
  const processedResults = results.map(resume => {
    if (requiredSkills.length === 0) {
      return { ...resume, skillMatch: { matchedSkills: [], matchPercentage: 0 } };
    }

    const resumeSkillsLower = resume.skills.map(skill => skill.toLowerCase());
    const matchedSkills = requiredSkills.filter(reqSkill =>
      resumeSkillsLower.some(resumeSkill => 
        resumeSkill.includes(reqSkill.toLowerCase()) || reqSkill.toLowerCase().includes(resumeSkill)
      )
    );

    const matchPercentage = Math.round((matchedSkills.length / requiredSkills.length) * 100);

    return {
      ...resume,
      skillMatch: {
        matchedSkills,
        matchPercentage
      }
    };
  });

  // Sort by skill match if enabled
  const sortedResults = sortByMatch && requiredSkills.length > 0
    ? [...processedResults].sort((a, b) => (b.skillMatch?.matchPercentage || 0) - (a.skillMatch?.matchPercentage || 0))
    : processedResults;

  const isSkillMatched = (skill: string) => {
    if (requiredSkills.length === 0) return false;
    return requiredSkills.some(reqSkill =>
      skill.toLowerCase().includes(reqSkill.toLowerCase()) || reqSkill.toLowerCase().includes(skill.toLowerCase())
    );
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(results, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "resumes.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 px-4 py-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="border border-neutral-800 bg-neutral-900 shadow-xl rounded-xl">
          <div className="text-center p-8 border-b border-neutral-800">
            <h1 className="text-4xl font-bold tracking-tight mb-4 text-gray-100">
              Resume Analyzer
            </h1>
            <p className="text-neutral-400 text-lg font-medium">
              Upload multiple PDF resumes to extract key information instantly. Filter by required skills.
            </p>
          </div>
          <div className="p-8">
            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200 ${
                isDragActive
                  ? "border-blue-500 bg-neutral-800 scale-[1.02] shadow-lg"
                  : "border-neutral-700 bg-neutral-900 hover:border-blue-400 hover:bg-neutral-800"
              }`}
            >
              <input {...getInputProps()} />
              <FileText className="mx-auto mb-6 h-16 w-16 text-neutral-400" />
              {isDragActive ? (
                <p className="text-xl font-semibold text-blue-400">Drop your PDFs here…</p>
              ) : (
                <div>
                  <p className="text-xl font-semibold text-gray-100 mb-3">
                    Drag & drop multiple resumes here, or{" "}
                    <span className="text-blue-400 underline">click to upload</span>
                  </p>
                  <p className="text-sm text-neutral-400">PDF files only • Multiple files supported</p>
                </div>
              )}
            </div>

            {/* Processing Status */}
            {loading && (
              <div className="mt-8 text-center space-y-3">
                <div className="inline-flex items-center gap-3 text-blue-400">
                  <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
                  <span className="text-xl">Processing resumes...</span>
                </div>
                {currentProcessing && (
                  <p className="text-neutral-400">Current: {currentProcessing}</p>
                )}
                {processingQueue.length > 0 && (
                  <p className="text-neutral-500">
                    Queue: {processingQueue.map(f => f.name).join(", ")}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Skills Filter */}
        {results.length > 0 && (
          <div className="border border-neutral-800 bg-neutral-900 shadow-xl rounded-xl">
            <div className="p-6 border-b border-neutral-800">
              <div className="flex items-center gap-3 mb-4">
                <Search className="h-6 w-6 text-cyan-400" />
                <h2 className="text-xl font-bold text-gray-100">Required Skills Filter</h2>
              </div>
              
              <div className="flex gap-3 mb-4">
                <input
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Add required skill (e.g., React, Python, etc.)"
                  className="flex-1 px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-400 focus:border-blue-500 focus:outline-none"
                />
                <button
                  onClick={addSkill}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors"
                >
                  Add
                </button>
              </div>

              {requiredSkills.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {requiredSkills.map((skill, index) => (
                      <span
                        key={index}
                        className="inline-flex items-center gap-2 bg-cyan-900/50 text-cyan-100 border border-cyan-700 px-3 py-1 rounded-full text-sm font-medium"
                      >
                        {skill}
                        <button
                          onClick={() => removeSkill(skill)}
                          className="hover:text-cyan-300 transition-colors"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  
                  <button
                    onClick={() => setSortByMatch(!sortByMatch)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                      sortByMatch
                        ? "bg-green-900/50 text-green-100 border border-green-700"
                        : "bg-neutral-800 text-neutral-300 border border-neutral-700 hover:bg-neutral-700"
                    }`}
                  >
                    <Filter className="h-4 w-4" />
                    {sortByMatch ? "Sorted by Match ✓" : "Sort by Skill Match"}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Results */}
        {sortedResults.length > 0 && (
          <div className="border border-neutral-800 bg-neutral-900 shadow-xl rounded-xl">
            <div className="flex flex-row items-center justify-between p-8 border-b border-neutral-800">
              <h2 className="text-2xl font-bold text-gray-100">
                Processed Resumes ({sortedResults.length})
              </h2>
              <button 
                onClick={exportJSON} 
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-lg shadow flex items-center gap-2 transition-colors"
              >
                <Download className="h-5 w-5" />
                Export JSON
              </button>
            </div>
            <div className="p-8">
              <div className="space-y-8">
                {sortedResults.map((result, index) => (
                  <div key={index} className="border border-neutral-700 rounded-xl p-8 bg-neutral-800/50 hover:bg-neutral-800 transition-colors">
                    {/* Skill Match Score */}
                    {requiredSkills.length > 0 && result.skillMatch && (
                      <div className="mb-6 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Star className="h-5 w-5 text-yellow-400" />
                          <span className="text-lg font-semibold text-yellow-400">
                            Skill Match: {result.skillMatch.matchPercentage}%
                          </span>
                          <span className="text-neutral-400">
                            ({result.skillMatch.matchedSkills.length}/{requiredSkills.length} skills matched)
                          </span>
                        </div>
                        {result.skillMatch.matchPercentage > 0 && (
                          <div className="w-32 h-2 bg-neutral-700 rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-gradient-to-r from-yellow-600 to-green-500 transition-all duration-500"
                              style={{ width: `${result.skillMatch.matchPercentage}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                      {/* Left Column - Basic Info */}
                      <div className="space-y-6">
                        <div className="flex items-center gap-3 text-neutral-300 pb-4 border-b border-neutral-700">
                          <FileText className="h-6 w-6 text-blue-400" />
                          <span className="font-bold text-xl">{result.filename}</span>
                          <span className="text-sm text-neutral-500 ml-auto">{result.extractionMethod}</span>
                        </div>
                        
                        <div className="space-y-5">
                          <div className="flex items-start gap-4">
                            <User className="h-5 w-5 text-green-400 flex-shrink-0 mt-1" />
                            <div className="flex-1">
                              <span className="text-sm text-neutral-400 block mb-1 uppercase tracking-wide">Name</span>
                              <span className="text-neutral-100 font-semibold text-lg">{result.name}</span>
                            </div>
                          </div>
                          
                          <div className="flex items-start gap-4">
                            <Mail className="h-5 w-5 text-orange-400 flex-shrink-0 mt-1" />
                            <div className="flex-1">
                              <span className="text-sm text-neutral-400 block mb-1 uppercase tracking-wide">Email</span>
                              <span className="text-neutral-100 font-semibold text-lg break-all">{result.email}</span>
                            </div>
                          </div>
                          
                          <div className="flex items-start gap-4">
                            <Phone className="h-5 w-5 text-purple-400 flex-shrink-0 mt-1" />
                            <div className="flex-1">
                              <span className="text-sm text-neutral-400 block mb-1 uppercase tracking-wide">Phone</span>
                              <span className="text-neutral-100 font-semibold text-lg">{result.phone}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      
                      {/* Right Column - Skills */}
                      <div className="space-y-6">
                        <div className="flex items-center gap-3 text-neutral-300 pb-4 border-b border-neutral-700">
                          <Code className="h-6 w-6 text-cyan-400" />
                          <span className="font-bold text-xl">Skills</span>
                        </div>
                        
                        <div className="flex flex-wrap gap-3">
                          {Array.isArray(result.skills) ? (
                            result.skills.map((skill, skillIndex) => {
                              const isMatched = isSkillMatched(skill);
                              return (
                                <span 
                                  key={skillIndex}
                                  className={`text-sm px-4 py-2 rounded-full font-medium transition-colors border ${
                                    isMatched
                                      ? "bg-green-900/50 text-green-100 border-green-700 shadow-md shadow-green-900/20"
                                      : "bg-blue-900/50 text-blue-100 border-blue-700 hover:bg-blue-800/50"
                                  }`}
                                >
                                  {skill}
                                  {isMatched && <span className="ml-1">✓</span>}
                                </span>
                              );
                            })
                          ) : (
                            <span className="bg-neutral-700 text-neutral-300 border border-neutral-600 text-sm px-4 py-2 rounded-full font-medium">
                              {result.skills}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    {/* Text Preview */}
                    {result.textPreview && (
                      <details className="mt-8">
                        <summary className="cursor-pointer text-neutral-400 hover:text-neutral-300 text-sm font-semibold uppercase tracking-wide mb-4">
                          View Text Preview
                        </summary>
                        <div className="mt-4 p-6 bg-neutral-900 rounded-lg border border-neutral-700">
                          <pre className="text-sm text-neutral-300 whitespace-pre-wrap font-mono overflow-x-auto leading-relaxed">
                            {result.textPreview}
                          </pre>
                        </div>
                      </details>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {results.length === 0 && !loading && (
          <div className="border border-neutral-800 bg-neutral-900 shadow-xl rounded-xl">
            <div className="py-16 text-center">
              <FileText className="mx-auto mb-6 h-20 w-20 text-neutral-600" />
              <h3 className="text-xl font-semibold text-neutral-300 mb-3">No resumes processed yet</h3>
              <p className="text-neutral-500 text-lg">Upload multiple PDF resumes to get started</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}