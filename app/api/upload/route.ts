// app/api/upload/route.ts
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

// Type declarations for pdf2json since @types/pdf2json doesn't exist
declare module "pdf2json" {
  interface PDFParser {
    on(event: "pdfParser_dataError", callback: (error: any) => void): void;
    on(event: "pdfParser_dataReady", callback: (pdfData: any) => void): void;
    parseBuffer(buffer: Buffer): void;
  }
  
  interface PDFParserConstructor {
    new (context?: any, needRawText?: number): PDFParser;
  }
  
  const PDFParser: PDFParserConstructor;
  export default PDFParser;
}

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

async function extractWithGemini(text: string): Promise<any> {
  try {
    console.log("🤖 Attempting extraction with Gemini 2.0 Flash-Lite...");
    
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash-lite" });
    
    const prompt = `
You are a resume parsing expert. Extract the following information from this resume text and return ONLY a valid JSON object with no additional text or formatting:

{
  "name": "Full name of the person",
  "email": "Email address", 
  "phone": "Phone number",
  "skills": ["array", "of", "individual", "skills"]
}

Rules:
- If any field is not found, use "Not found" as the value
- For skills, extract individual technologies, programming languages, frameworks, tools, etc.
- Return only the JSON object, no other text
- Ensure the JSON is valid and properly formatted

Resume text:
${text}
`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const generatedText = response.text();
    
    console.log("🤖 Gemini raw response:", generatedText);
    
    // Clean up the response to extract JSON
    const jsonMatch = generatedText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("No JSON found in Gemini response");
    }
    
    const parsedData = JSON.parse(jsonMatch[0]);
    console.log("✅ Gemini extraction successful!");
    
    return parsedData;
    
  } catch (error: any) {
    console.error("❌ Gemini extraction failed:", error.message);
    throw error;
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    if (file.type !== "application/pdf") {
      return NextResponse.json({ error: "Only PDF files are allowed" }, { status: 400 });
    }

    console.log("📄 Processing PDF:", file.name, "Size:", file.size);

    // Convert File → ArrayBuffer → Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    console.log("✅ Buffer created, size:", buffer.length);

    // First, extract text from PDF
    let extractedText = "";
    
    try {
      console.log("🔄 Extracting text with pdf2json...");
      
      // Dynamic import of pdf2json
      const PDFParser = (await import("pdf2json")).default;
      
      // Create parser instance
      const pdfParser = new PDFParser(null, 1);
      
      // Extract text using promise wrapper
      extractedText = await new Promise<string>((resolve, reject) => {
        let fullText = "";
        
        pdfParser.on("pdfParser_dataError", (errData: any) => {
          console.error("❌ pdf2json parsing error:", errData.parserError);
          reject(new Error(errData.parserError));
        });
        
        pdfParser.on("pdfParser_dataReady", (pdfData: any) => {
          try {
            console.log("📊 PDF data ready, processing...");
            
            // Extract text from all pages
            if (pdfData.Pages && Array.isArray(pdfData.Pages)) {
              pdfData.Pages.forEach((page: any, pageIndex: number) => {
                console.log(`📄 Processing page ${pageIndex + 1}`);
                
                if (page.Texts && Array.isArray(page.Texts)) {
                  page.Texts.forEach((textItem: any) => {
                    if (textItem.R && Array.isArray(textItem.R)) {
                      textItem.R.forEach((run: any) => {
                        if (run.T) {
                          // Decode URI component and clean up
                          try {
                            const decodedText = decodeURIComponent(run.T);
                            fullText += decodedText + " ";
                          } catch (decodeError) {
                            // If decoding fails, use raw text
                            fullText += run.T + " ";
                          }
                        }
                      });
                    }
                  });
                  fullText += "\n"; // Add line break after each page
                }
              });
            }
            
            console.log("✅ pdf2json extraction completed! Text length:", fullText.length);
            resolve(fullText.trim());
          } catch (processingError: any) {
            console.error("❌ Error processing PDF data:", processingError);
            reject(processingError);
          }
        });
        
        // Parse the buffer
        try {
          pdfParser.parseBuffer(buffer);
        } catch (parseError: any) {
          console.error("❌ Error calling parseBuffer:", parseError);
          reject(parseError);
        }
      });
      
    } catch (pdf2jsonError: any) {
      console.error("❌ pdf2json failed:", pdf2jsonError.message);
      throw new Error(`PDF text extraction failed: ${pdf2jsonError.message}`);
    }

    console.log("📝 Extracted text length:", extractedText.length);

    // Now try to parse with Gemini first, then fallback to manual parsing
    let parsedData;
    
    try {
      // Method 1: Use Gemini for intelligent extraction
      const geminiResult = await extractWithGemini(extractedText);
      parsedData = {
        filename: file.name,
        name: geminiResult.name,
        email: geminiResult.email, 
        phone: geminiResult.phone,
        skills: geminiResult.skills,
        textPreview: extractedText.substring(0, 500),
        extractionMethod: "Gemini AI"
      };
      
    } catch (geminiError: any) {
      console.error("❌ Gemini extraction failed:", geminiError.message);
      console.log("🔄 Falling back to manual extraction...");
      
      // Method 2: Fallback to manual parsing
      parsedData = parseResumeTextManually(extractedText, file.name);
      parsedData.extractionMethod = "Manual parsing";
    }
    
    console.log("✅ Processing completed successfully using:", parsedData.extractionMethod);
    return NextResponse.json(parsedData);

  } catch (err: any) {
    console.error("❌ Upload error:", err);
    console.error("❌ Error stack:", err.stack);
    
    const errorMessage = err?.message || "Unknown error occurred";
    const errorDetails = {
      error: errorMessage,
      type: err?.name || "UnknownError", 
      stack: process.env.NODE_ENV === "development" ? err?.stack : undefined
    };
    
    console.error("❌ Returning error response:", errorDetails);
    return NextResponse.json(errorDetails, { status: 500 });
  }
}

function parseResumeTextManually(text: string, filename: string) {
  const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  
  // Extract email
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/;
  const emailMatch = text.match(emailRegex);
  const email = emailMatch ? emailMatch[0] : "Not found";

  // Extract phone - improved regex for various formats
  const phoneRegex = /(\+?\d{1,3}[-.\s]?)?\(?\d{2,5}\)?[-.\s]?\d{2,5}[-.\s]?\d{2,6}/;
  const phoneMatch = text.match(phoneRegex);
  const phone = phoneMatch ? phoneMatch[0] : "Not found";

  // Extract name (heuristic: first meaningful line)
  let name = "Not found";
  for (const line of lines) {
    if (line.length > 2 && line.length < 50 && !emailRegex.test(line) && !phoneRegex.test(line)) {
      // Skip common resume headers
      const lowerLine = line.toLowerCase();
      if (!lowerLine.includes('resume') && 
          !lowerLine.includes('cv') && 
          !lowerLine.includes('curriculum') &&
          !lowerLine.includes('skills') &&
          !lowerLine.includes('experience') &&
          !lowerLine.includes('education') &&
          !lowerLine.includes('summary') &&
          !lowerLine.includes('objective')) {
        name = line;
        break;
      }
    }
  }

  // Extract skills
  const skillsList = [
    'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'PHP', 'Ruby', 'Go', 'Rust',
    'React', 'Angular', 'Vue', 'Node.js', 'Express', 'Django', 'Flask', 'Spring', 'Laravel', 'NextJS',
    'HTML', 'CSS', 'SASS', 'SCSS', 'Bootstrap', 'Tailwind', 'Material-UI', 'Chakra UI', 'Material UI',
    'MongoDB', 'PostgreSQL', 'MySQL', 'SQLite', 'Redis', 'Firebase', 'AWS', 'Azure', 'GCP',
    'Docker', 'Kubernetes', 'Git', 'GitHub', 'GitLab', 'Jenkins', 'CI/CD', 'DevOps',
    'Machine Learning', 'AI', 'Data Science', 'TensorFlow', 'PyTorch', 'Pandas', 'NumPy', 'scikit-learn',
    'Figma', 'Adobe XD', 'Photoshop', 'Illustrator', 'UI/UX', 'Design', 'Sketch', 'Linux', 'Ubuntu',
    'MERN Stack', 'Vite', 'Keras-RL2', 'Gymnasium', 'SQL', 'C/C++', 'Crypto'
  ];

  const foundSkills = skillsList.filter(skill => 
    text.toLowerCase().includes(skill.toLowerCase())
  );

  return {
    filename,
    name,
    email,
    phone,
    skills: foundSkills.length > 0 ? foundSkills : ["No skills detected"],
    textPreview: text.substring(0, 500)
  };
}