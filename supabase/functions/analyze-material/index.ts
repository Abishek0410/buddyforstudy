import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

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
    
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Fetch material
    const { data: material, error: materialError } = await supabaseClient
      .from('study_materials')
      .select('*')
      .eq('id', materialId)
      .single();

    if (materialError) throw materialError;

    // Download file from storage
    const { data: fileData, error: downloadError } = await supabaseClient.storage
      .from('study-materials')
      .download(material.file_path);

    if (downloadError) throw downloadError;

    const fileText = await fileData.text();
    const extractedText = fileText.slice(0, 5000); // Limit to 5000 chars

    // Update material with extracted text
    await supabaseClient
      .from('study_materials')
      .update({ extracted_text: extractedText })
      .eq('id', materialId);

    // Call Lovable AI for analysis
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
            content: 'You are a study assistant. Generate a concise summary and 5 multiple-choice questions based on the study material provided.'
          },
          { 
            role: 'user', 
            content: `Analyze this study material and provide:\n1. A brief summary (2-3 sentences)\n2. Five multiple-choice questions with 4 options each (mark correct answer)\n\nMaterial:\n${extractedText}`
          }
        ],
      }),
    });

    const analysisData = await analysisResponse.json();
    const aiResponse = analysisData.choices[0].message.content;

    // Create analysis record
    const { data: analysis, error: analysisInsertError } = await supabaseClient
      .from('analyses')
      .insert({
        user_id: material.user_id,
        material_id: materialId,
        summary: aiResponse.slice(0, 500),
        knowledge_level: 'Beginner',
        score: 0,
      })
      .select()
      .single();

    if (analysisInsertError) throw analysisInsertError;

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
