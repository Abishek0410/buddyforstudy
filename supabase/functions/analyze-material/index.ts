import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import mammoth from 'https://esm.sh/mammoth@1.6.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Chunk text for large documents to avoid token limits
function chunkText(text: string, maxChunkSize = 6000): string[] {
  const chunks: string[] = [];
  let currentChunk = '';
  const sentences = text.split(/(?<=[.!?])\s+/);

  for (const sentence of sentences) {
    if ((currentChunk + sentence).length > maxChunkSize && currentChunk.length > 0) {
      chunks.push(currentChunk.trim());
      currentChunk = sentence;
    } else {
      currentChunk += ' ' + sentence;
    }
  }

  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  return chunks.length > 0 ? chunks : [text.slice(0, maxChunkSize)];
}

async function callLovableWithRetry(body: any, retries = 1) {
  const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
  if (!LOVABLE_API_KEY) {
    throw new Error('LOVABLE_API_KEY is not configured');
  }

  let lastError: any = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${LOVABLE_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const text = await response.text();
        console.error('AI gateway error:', response.status, text);
        if (response.status === 402) {
          throw new Error('AI credits exhausted. Please add funds to your Lovable AI workspace.');
        }
        if (response.status === 429) {
          throw new Error('AI rate limit exceeded. Please wait a moment and try again.');
        }
        throw new Error(`AI gateway error (${response.status})`);
      }

      return await response.json();
    } catch (err) {
      lastError = err;
      console.error(`AI call failed (attempt ${attempt + 1}):`, err);
      if (attempt === retries) break;
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }

  throw lastError || new Error('Unknown AI error');
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { materialId } = await req.json();
    
    // Validate materialId format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!materialId || !uuidRegex.test(materialId)) {
      return new Response(JSON.stringify({ error: 'Invalid material ID' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Get authenticated user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Authorization required' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    );

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(
      authHeader.replace('Bearer ', '')
    );

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Use service role for operations
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Fetch material and verify ownership
    const { data: material, error: materialError } = await supabaseAdmin
      .from('study_materials')
      .select('*')
      .eq('id', materialId)
      .single();

    if (materialError) throw materialError;

    // Verify user owns this material
    if (material.user_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Download file from storage
    const { data: fileData, error: downloadError } = await supabaseAdmin.storage
      .from('study-materials')
      .download(material.file_path);

    if (downloadError) throw downloadError;

    // Extract text based on file type
    let extractedText = '';
    const fileType = material.file_type.toLowerCase();
    const MAX_TEXT_LENGTH = 20000;
    const MIN_MEANINGFUL_LENGTH = 200;

    console.log(`Processing file: ${material.file_name}, type: ${fileType}`);

    // Helper to check if text is educational content (not PDF metadata)
    const isEducationalContent = (text: string): boolean => {
      // Check for PDF structure markers that indicate binary/metadata extraction
      const pdfMarkers = ['%PDF-', '/FlateDecode', '/Length', 'obj', 'endobj', 'stream', 'endstream', '/Filter'];
      const markerCount = pdfMarkers.filter(m => text.includes(m)).length;
      if (markerCount >= 3) return false;
      
      // Check for meaningful sentences (at least some words 4+ chars connected)
      const sentences = text.match(/[A-Z][a-z]{3,}(\s+[a-z]{3,}){2,}/g) || [];
      return sentences.length >= 3;
    };

    try {
      if (fileType === 'application/pdf' || material.file_name.endsWith('.pdf')) {
        // Extract text from PDF by decoding and filtering readable content
        const arrayBuffer = await fileData.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        
        // Decode as text and extract readable portions
        const decoder = new TextDecoder('utf-8', { fatal: false });
        const rawText = decoder.decode(bytes);
        
        // Extract text between stream markers and parentheses (common PDF text locations)
        const textParts: string[] = [];
        
        // Method 1: Extract text from parentheses (common in PDF)
        const parenMatches = rawText.match(/\(([^()]{3,})\)/g) || [];
        for (const match of parenMatches) {
          const content = match.slice(1, -1);
          // Filter out binary-looking content
          if (/^[a-zA-Z0-9\s.,;:!?'"()-]+$/.test(content) && content.length > 3) {
            textParts.push(content);
          }
        }
        
        // Method 2: Extract readable sentence-like patterns
        const sentenceMatches = rawText.match(/[A-Z][a-z]+(?:\s+[a-zA-Z]+){2,}[.!?]?/g) || [];
        textParts.push(...sentenceMatches);
        
        // Method 3: Look for BT/ET text blocks
        const btEtMatches = rawText.match(/BT[\s\S]*?ET/g) || [];
        for (const block of btEtMatches) {
          const tjMatches = block.match(/\[([^\]]+)\]\s*TJ/g) || [];
          for (const tj of tjMatches) {
            const innerText = tj.match(/\(([^)]+)\)/g) || [];
            textParts.push(...innerText.map(t => t.slice(1, -1)));
          }
        }
        
        // Combine and clean
        const combined = textParts.join(' ')
          .replace(/[^\x20-\x7E\s]/g, '') // Remove non-printable
          .replace(/\s+/g, ' ')
          .trim();
        
        extractedText = combined.slice(0, MAX_TEXT_LENGTH);
        
        // If extraction yielded little content, try simpler approach
        if (extractedText.length < MIN_MEANINGFUL_LENGTH) {
          const simpleText = rawText
            .replace(/[^\x20-\x7E\s]/g, '')
            .replace(/\s+/g, ' ')
            .replace(/(%PDF|obj|endobj|stream|endstream|xref|startxref|trailer)/gi, ' ')
            .trim();
          
          // Extract only word sequences
          const words = simpleText.match(/[a-zA-Z]{2,}(?:\s+[a-zA-Z]{2,}){1,}/g) || [];
          extractedText = words.join(' ').slice(0, MAX_TEXT_LENGTH);
        }
      } else if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || material.file_name.endsWith('.docx')) {
        const arrayBuffer = await fileData.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        extractedText = (result.value || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
      } else {
        // Plain text files
        const raw = await fileData.text();
        extractedText = (raw || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
      }
    } catch (extractionError) {
      console.error('Text extraction error:', extractionError);
      return new Response(JSON.stringify({ error: 'Failed to extract text. Please try uploading a DOCX or TXT file for best results.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log(`Extracted ${extractedText.length} characters`);

    // Validate meaningful educational content
    if (!extractedText || extractedText.length < MIN_MEANINGFUL_LENGTH) {
      return new Response(JSON.stringify({ 
        error: 'The document does not contain enough readable text. Please upload a document with more content.' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (!isEducationalContent(extractedText)) {
      return new Response(JSON.stringify({ 
        error: 'Could not extract readable educational content. Please upload a DOCX or TXT file with clear text content.' 
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Update material with extracted text immediately
    await supabaseAdmin
      .from('study_materials')
      .update({ extracted_text: extractedText })
      .eq('id', materialId);

    // For large documents, process in chunks and create a condensed version for quiz generation
    let contentForQuiz = extractedText;
    const chunks = chunkText(extractedText, 6000);
    
    if (chunks.length > 2) {
      console.log(`Large document detected: ${chunks.length} chunks. Condensing for quiz generation...`);
      
      // Summarize chunks to create condensed content for quiz
      const chunkSummaries: string[] = [];
      for (let i = 0; i < Math.min(chunks.length, 3); i++) {
        try {
          const summaryResponse = await callLovableWithRetry({
            model: 'google/gemini-2.5-flash',
            messages: [
              {
                role: 'system',
                content: 'Extract key facts, concepts, and definitions from this text in a concise bullet format.'
              },
              {
                role: 'user',
                content: chunks[i]
              }
            ]
          }, 1);
          
          if (summaryResponse.choices?.[0]?.message?.content) {
            chunkSummaries.push(summaryResponse.choices[0].message.content);
          }
        } catch (chunkError) {
          console.error(`Chunk ${i} summarization failed:`, chunkError);
        }
      }
      
      if (chunkSummaries.length > 0) {
        contentForQuiz = chunkSummaries.join('\n\n');
      }
    }

    console.log('Generating quiz from content...');

    // Call Lovable AI for quiz generation - strict educational content-based questions
    const analysisData = await callLovableWithRetry({
      model: 'google/gemini-2.5-flash',
      messages: [
        {
          role: 'system',
          content: `You are an educational quiz generator. Create questions about the EDUCATIONAL TOPICS and CONCEPTS in the study material.

STRICT RULES:
1. Generate questions about the SUBJECT MATTER being taught (e.g., science concepts, historical events, definitions, theories)
2. NEVER create questions about:
   - File formats, file types, or document structure
   - PDF headers, encoding, or technical metadata
   - How the document was created or formatted
3. Focus on: definitions, concepts, facts, relationships, processes, and key terms from the syllabus/topics
4. Each question must test understanding of the educational content
5. All 4 answer options must be relevant to the topic being studied`
        },
        {
          role: 'user',
          content: `This is educational study material. Generate 10 multiple-choice questions that test the student's understanding of the TOPICS and CONCEPTS taught in this material:\n\n${contentForQuiz}`
        }
      ],
      tools: [
        {
          type: 'function',
          function: {
            name: 'create_quiz',
            description: 'Generate a quiz with summary and questions from study material',
            parameters: {
              type: 'object',
              properties: {
                summary: {
                  type: 'string',
                  description: 'A concise 2-3 sentence summary of the study material'
                },
                questions: {
                  type: 'array',
                  description: 'Array of 10 multiple-choice questions',
                  items: {
                    type: 'object',
                    properties: {
                      question_text: { type: 'string' },
                      option_a: { type: 'string' },
                      option_b: { type: 'string' },
                      option_c: { type: 'string' },
                      option_d: { type: 'string' },
                      correct_answer: {
                        type: 'string',
                        enum: ['A', 'B', 'C', 'D']
                      }
                    },
                    required: ['question_text', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_answer']
                  },
                  minItems: 10,
                  maxItems: 10
                }
              },
              required: ['summary', 'questions']
            }
          }
        }
      ],
      tool_choice: { type: 'function', function: { name: 'create_quiz' } }
    }, 1);

    console.log('AI quiz response:', JSON.stringify(analysisData));

    if (!analysisData.choices?.[0]?.message?.tool_calls?.[0]) {
      throw new Error('AI did not return structured quiz data');
    }

    const quizArgs = analysisData.choices[0].message.tool_calls[0].function.arguments;
    let quizData: any;
    try {
      quizData = typeof quizArgs === 'string' ? JSON.parse(quizArgs) : quizArgs;
    } catch (e) {
      console.error('Failed to parse quiz data JSON:', quizArgs);
      throw new Error('AI returned invalid quiz data');
    }

    if (!quizData.questions || !Array.isArray(quizData.questions) || quizData.questions.length === 0) {
      throw new Error('AI did not generate any quiz questions');
    }

    // Create analysis record
    const { data: analysis, error: analysisInsertError } = await supabaseAdmin
      .from('analyses')
      .insert({
        user_id: material.user_id,
        material_id: materialId,
        summary: quizData.summary,
        knowledge_level: 'Beginner',
        score: 0,
      })
      .select()
      .single();

    if (analysisInsertError) throw analysisInsertError;

    // Insert questions
    const questionsToInsert = quizData.questions.map((q: any, index: number) => ({
      analysis_id: analysis.id,
      question_text: q.question_text,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d,
      correct_answer: q.correct_answer,
      question_order: index + 1
    }));

    const { error: questionsError } = await supabaseAdmin
      .from('questions')
      .insert(questionsToInsert);

    if (questionsError) throw questionsError;

    // Generate study tips (best-effort; analysis and quiz are already created)
    const tipsBody = {
      model: 'google/gemini-2.5-flash',
      messages: [
        {
          role: 'system',
          content: 'You are a study coach providing personalized learning tips.'
        },
        {
          role: 'user',
          content: `Based on this study material summary, provide 3 personalized study tips:\n\n${quizData.summary}`
        }
      ],
      tools: [
        {
          type: 'function',
          function: {
            name: 'generate_tips',
            description: 'Generate study tips',
            parameters: {
              type: 'object',
              properties: {
                tips: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      category: { type: 'string' },
                      tip_text: { type: 'string' }
                    },
                    required: ['category', 'tip_text']
                  },
                  minItems: 3,
                  maxItems: 3
                }
              },
              required: ['tips']
            }
          }
        }
      ],
      tool_choice: { type: 'function', function: { name: 'generate_tips' } }
    };

    try {
      const tipsData = await callLovableWithRetry(tipsBody, 1);
      if (tipsData.choices?.[0]?.message?.tool_calls?.[0]) {
        const tipsArgs = tipsData.choices[0].message.tool_calls[0].function.arguments;
        const tips = typeof tipsArgs === 'string' ? JSON.parse(tipsArgs) : tipsArgs;
        const tipsToInsert = tips.tips.map((tip: any) => ({
          user_id: material.user_id,
          analysis_id: analysis.id,
          category: tip.category,
          tip_text: tip.tip_text
        }));

        await supabaseAdmin.from('study_tips').insert(tipsToInsert);
      }
    } catch (tipsError) {
      console.error('Study tips generation failed, continuing without tips:', tipsError);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Analysis error:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
