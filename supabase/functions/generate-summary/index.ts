import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import mammoth from 'https://esm.sh/mammoth@1.6.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function callLovableWithRetry(body: any, retries = 2) {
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
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }

  throw lastError || new Error('Unknown AI error');
}

// Split text into chunks for large documents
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

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { materialId } = await req.json();

    // Validate materialId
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

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Fetch material
    const { data: material, error: materialError } = await supabaseAdmin
      .from('study_materials')
      .select('*, analyses(id, summary)')
      .eq('id', materialId)
      .single();

    if (materialError) throw materialError;

    if (material.user_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Check if we already have extracted text
    let extractedText = material.extracted_text;

    // If no extracted text, extract it now
    if (!extractedText) {
      console.log('No extracted text found, extracting from file...');
      
      const { data: fileData, error: downloadError } = await supabaseAdmin.storage
        .from('study-materials')
        .download(material.file_path);

      if (downloadError) throw downloadError;

      const fileType = material.file_type.toLowerCase();

      const MAX_TEXT = 20000;
      
      if (fileType === 'application/pdf' || material.file_name.endsWith('.pdf')) {
        // Enhanced PDF text extraction
        const arrayBuffer = await fileData.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        const decoder = new TextDecoder('utf-8', { fatal: false });
        const rawText = decoder.decode(bytes);
        
        const textParts: string[] = [];
        
        // Method 1: Extract text from PDF string literals
        const stringMatches = rawText.match(/\(([^\\()]{2,})\)/g) || [];
        for (const match of stringMatches) {
          let content = match.slice(1, -1);
          content = content.replace(/\\n/g, ' ').replace(/\\r/g, ' ').replace(/\\t/g, ' ');
          if (/[a-zA-Z]{2,}/.test(content) && content.length >= 2) {
            textParts.push(content);
          }
        }
        
        // Method 2: Extract from BT/ET text blocks
        const textBlocks = rawText.match(/BT[\s\S]{1,5000}?ET/g) || [];
        for (const block of textBlocks) {
          const tjMatches = block.match(/\(([^)]+)\)\s*Tj/g) || [];
          for (const tj of tjMatches) {
            const inner = tj.match(/\(([^)]+)\)/);
            if (inner) textParts.push(inner[1]);
          }
          const tjArrays = block.match(/\[([^\]]+)\]\s*TJ/gi) || [];
          for (const arr of tjArrays) {
            const innerStrings = arr.match(/\(([^)]+)\)/g) || [];
            textParts.push(...innerStrings.map(s => s.slice(1, -1)));
          }
        }
        
        // Method 3: Extract readable word sequences
        const wordSequences = rawText.match(/[A-Za-z][a-z]+(?:\s+[A-Za-z][a-z]+){2,}/g) || [];
        textParts.push(...wordSequences);
        
        const uniqueParts = [...new Set(textParts)];
        let combined = uniqueParts.join(' ')
          .replace(/[^\x20-\x7E]/g, ' ')
          .replace(/\s+/g, ' ')
          .replace(/\b(obj|endobj|stream|endstream|xref|startxref|trailer|PDF)\b/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        
        extractedText = combined.slice(0, MAX_TEXT);
        console.log(`PDF extraction: ${extractedText.length} chars`);
        
      } else if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || material.file_name.endsWith('.docx')) {
        const arrayBuffer = await fileData.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        extractedText = (result.value || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
        console.log(`DOCX extraction: ${extractedText.length} chars`);
      } else {
        const raw = await fileData.text();
        extractedText = (raw || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
        console.log(`TXT extraction: ${extractedText.length} chars`);
      }

      if (!extractedText || extractedText.length < 100) {
        return new Response(JSON.stringify({ error: 'Document does not contain enough readable text.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // Generate topic-wise summary using AI
    console.log('Generating topic-wise summary...');
    
    // For very large content, process in chunks
    const chunks = chunkText(extractedText, 6000);
    let combinedContent = extractedText;
    
    if (chunks.length > 2) {
      // Summarize each chunk first, then combine
      console.log(`Processing ${chunks.length} chunks...`);
      const chunkSummaries: string[] = [];
      
      for (let i = 0; i < Math.min(chunks.length, 4); i++) {
        const chunkResponse = await callLovableWithRetry({
          model: 'google/gemini-2.5-flash',
          messages: [
            {
              role: 'system',
              content: 'Summarize this section of a study document in 2-3 sentences, preserving key concepts and topics.'
            },
            {
              role: 'user',
              content: chunks[i]
            }
          ]
        }, 1);
        
        if (chunkResponse.choices?.[0]?.message?.content) {
          chunkSummaries.push(chunkResponse.choices[0].message.content);
        }
      }
      
      combinedContent = chunkSummaries.join('\n\n');
    }

    // Generate the final topic-wise summary - strictly from educational content
    const summaryResponse = await callLovableWithRetry({
      model: 'google/gemini-2.5-flash',
      messages: [
        {
          role: 'system',
          content: `You are an educational content summarizer. Summarize the EDUCATIONAL TOPICS being taught.

STRICT RULES:
1. Identify and summarize the SUBJECT MATTER (e.g., science topics, historical events, theories, concepts)
2. NEVER include information about:
   - File formats or document structure
   - Technical metadata or encoding
   - How the content was formatted
3. Focus ONLY on: main topics, definitions, key concepts, important facts, and learning objectives
4. Present the summary as if you're helping a student understand what they need to learn`
        },
        {
          role: 'user',
          content: `Summarize the educational topics and concepts from this study material:\n\n${combinedContent}`
        }
      ],
      tools: [
        {
          type: 'function',
          function: {
            name: 'create_summary',
            description: 'Generate a structured topic-wise summary',
            parameters: {
              type: 'object',
              properties: {
                title: {
                  type: 'string',
                  description: 'A short title for the study material'
                },
                overview: {
                  type: 'string',
                  description: 'A brief 2-3 sentence overview of the entire material'
                },
                topics: {
                  type: 'array',
                  description: 'Array of main topics with their summaries',
                  items: {
                    type: 'object',
                    properties: {
                      topic_name: { type: 'string' },
                      summary: { type: 'string' },
                      key_points: {
                        type: 'array',
                        items: { type: 'string' }
                      }
                    },
                    required: ['topic_name', 'summary', 'key_points']
                  },
                  minItems: 2,
                  maxItems: 8
                },
                key_takeaways: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '3-5 most important takeaways'
                }
              },
              required: ['title', 'overview', 'topics', 'key_takeaways']
            }
          }
        }
      ],
      tool_choice: { type: 'function', function: { name: 'create_summary' } }
    }, 2);

    console.log('Summary AI response received');

    if (!summaryResponse.choices?.[0]?.message?.tool_calls?.[0]) {
      throw new Error('AI did not return structured summary data');
    }

    const summaryArgs = summaryResponse.choices[0].message.tool_calls[0].function.arguments;
    let summaryData: any;
    try {
      summaryData = typeof summaryArgs === 'string' ? JSON.parse(summaryArgs) : summaryArgs;
    } catch (e) {
      console.error('Failed to parse summary JSON:', summaryArgs);
      throw new Error('AI returned invalid summary data');
    }

    if (!summaryData.topics || summaryData.topics.length === 0) {
      throw new Error('AI did not generate any topic summaries');
    }

    return new Response(JSON.stringify({ 
      success: true, 
      summary: summaryData,
      materialTitle: material.title
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Summary generation error:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : 'Failed to generate summary. Please try again.' 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
