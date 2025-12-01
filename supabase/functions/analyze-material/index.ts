import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import * as pdfjsLib from 'https://esm.sh/pdfjs-dist@3.11.174/build/pdf.mjs';
import mammoth from 'https://esm.sh/mammoth@1.6.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

    if (fileType === 'application/pdf' || material.file_name.endsWith('.pdf')) {
      // Parse PDF using pdfjs-dist
      try {
        const arrayBuffer = await fileData.arrayBuffer();
        const typedArray = new Uint8Array(arrayBuffer);
        
        const pdf = await pdfjsLib.getDocument({ data: typedArray }).promise;
        const numPages = pdf.numPages;
        let text = '';
        
        // Extract text from all pages (limit to first 20 pages for performance)
        const maxPages = Math.min(numPages, 20);
        for (let i = 1; i <= maxPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const pageText = content.items.map((item: any) => item.str).join(' ');
          text += pageText + '\n';
          
          // Stop if we have enough text
          if (text.length >= 8000) break;
        }
        
        extractedText = text.slice(0, 8000);
      } catch (pdfError) {
        console.error('PDF parsing error:', pdfError);
        throw new Error('Failed to extract text from PDF file');
      }
    } else if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || material.file_name.endsWith('.docx')) {
      // Parse DOCX
      const arrayBuffer = await fileData.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      extractedText = result.value.slice(0, 8000);
    } else {
      // Plain text (TXT files)
      extractedText = (await fileData.text()).slice(0, 8000);
    }

    if (!extractedText || extractedText.trim().length < 50) {
      return new Response(JSON.stringify({ error: 'Could not extract sufficient text from the document' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // Update material with extracted text
    await supabaseAdmin
      .from('study_materials')
      .update({ extracted_text: extractedText })
      .eq('id', materialId);

    // Call Lovable AI for analysis with structured output
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    
    const analysisResponse = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { 
            role: 'system', 
            content: 'You are an educational assessment expert. Analyze study materials and create comprehensive quizzes.'
          },
          { 
            role: 'user', 
            content: `Analyze this study material and create a quiz.\n\nMaterial:\n${extractedText}`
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
      }),
    });

    const analysisData = await analysisResponse.json();
    console.log('AI Response:', JSON.stringify(analysisData));
    
    if (!analysisData.choices?.[0]?.message?.tool_calls?.[0]) {
      throw new Error('AI did not return structured quiz data');
    }

    const quizData = JSON.parse(analysisData.choices[0].message.tool_calls[0].function.arguments);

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

    // Generate study tips
    const tipsResponse = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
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
      }),
    });

    const tipsData = await tipsResponse.json();
    if (tipsData.choices?.[0]?.message?.tool_calls?.[0]) {
      const tips = JSON.parse(tipsData.choices[0].message.tool_calls[0].function.arguments);
      const tipsToInsert = tips.tips.map((tip: any) => ({
        user_id: material.user_id,
        analysis_id: analysis.id,
        category: tip.category,
        tip_text: tip.tip_text
      }));

      await supabaseAdmin.from('study_tips').insert(tipsToInsert);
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
