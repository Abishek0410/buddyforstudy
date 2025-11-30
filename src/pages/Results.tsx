import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Award, TrendingUp, CheckCircle2, XCircle, BookOpen } from 'lucide-react';
import { toast } from 'sonner';

interface Analysis {
  id: string;
  summary: string;
  knowledge_level: string;
  score: number;
  study_materials: {
    title: string;
  };
}

interface StudyTip {
  category: string;
  tip_text: string;
}

interface QuestionResult {
  question_text: string;
  user_answer: string;
  is_correct: boolean;
  correct_answer: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
}

export default function Results() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const analysisId = searchParams.get('analysis');

  const [loading, setLoading] = useState(true);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [tips, setTips] = useState<StudyTip[]>([]);
  const [results, setResults] = useState<QuestionResult[]>([]);

  useEffect(() => {
    const fetchResults = async () => {
      if (!user || !analysisId) {
        toast.error('Invalid results session');
        navigate('/progress');
        return;
      }

      try {
        // Fetch analysis
        const { data: analysisData, error: analysisError } = await supabase
          .from('analyses')
          .select('*, study_materials(title)')
          .eq('id', analysisId)
          .eq('user_id', user.id)
          .single();

        if (analysisError) throw analysisError;
        setAnalysis(analysisData);

        // Fetch study tips
        const { data: tipsData, error: tipsError } = await supabase
          .from('study_tips')
          .select('*')
          .eq('analysis_id', analysisId);

        if (tipsError) throw tipsError;
        setTips(tipsData || []);

        // Fetch question results
        const { data: answersData, error: answersError } = await supabase
          .from('answers')
          .select(`
            user_answer,
            is_correct,
            questions (
              question_text,
              correct_answer,
              option_a,
              option_b,
              option_c,
              option_d
            )
          `)
          .eq('user_id', user.id)
          .in('question_id', 
            (await supabase.from('questions').select('id').eq('analysis_id', analysisId)).data?.map(q => q.id) || []
          );

        if (answersError) throw answersError;

        const formattedResults = answersData?.map((answer: any) => ({
          question_text: answer.questions.question_text,
          user_answer: answer.user_answer,
          is_correct: answer.is_correct,
          correct_answer: answer.questions.correct_answer,
          option_a: answer.questions.option_a,
          option_b: answer.questions.option_b,
          option_c: answer.questions.option_c,
          option_d: answer.questions.option_d,
        })) || [];

        setResults(formattedResults);
      } catch (error: any) {
        console.error('Error fetching results:', error);
        toast.error('Failed to load results');
      } finally {
        setLoading(false);
      }
    };

    fetchResults();
  }, [user, analysisId, navigate]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="p-8">
        <Card className="glass p-12 text-center border-primary/20">
          <p className="text-muted-foreground">Results not found.</p>
          <Link to="/progress">
            <Button className="mt-4">View Progress</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const getKnowledgeLevelColor = (level: string) => {
    if (level === 'Advanced') return 'text-green-500';
    if (level === 'Intermediate') return 'text-yellow-500';
    return 'text-blue-500';
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-500';
    if (score >= 60) return 'text-yellow-500';
    return 'text-red-500';
  };

  return (
    <div className="p-8 animate-in max-w-6xl mx-auto">
      <div className="mb-8">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent mb-2">
          Quiz Results
        </h1>
        <p className="text-muted-foreground">{analysis.study_materials.title}</p>
      </div>

      {/* Score Card */}
      <Card className="glass p-8 border-primary/20 mb-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
          <div>
            <Award className={`h-12 w-12 mx-auto mb-3 ${getScoreColor(analysis.score)}`} />
            <div className={`text-5xl font-bold mb-2 ${getScoreColor(analysis.score)}`}>
              {analysis.score}%
            </div>
            <p className="text-muted-foreground">Your Score</p>
          </div>
          
          <div>
            <TrendingUp className={`h-12 w-12 mx-auto mb-3 ${getKnowledgeLevelColor(analysis.knowledge_level)}`} />
            <div className={`text-3xl font-bold mb-2 ${getKnowledgeLevelColor(analysis.knowledge_level)}`}>
              {analysis.knowledge_level}
            </div>
            <p className="text-muted-foreground">Knowledge Level</p>
          </div>
          
          <div>
            <BookOpen className="h-12 w-12 mx-auto mb-3 text-primary" />
            <div className="text-3xl font-bold mb-2 text-primary">
              {results.filter(r => r.is_correct).length}/{results.length}
            </div>
            <p className="text-muted-foreground">Correct Answers</p>
          </div>
        </div>
      </Card>

      {/* Summary */}
      <Card className="glass p-6 border-primary/20 mb-8">
        <h2 className="text-2xl font-bold mb-4">Summary</h2>
        <p className="text-muted-foreground">{analysis.summary}</p>
      </Card>

      {/* Study Tips */}
      {tips.length > 0 && (
        <Card className="glass p-6 border-secondary/20 mb-8">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <TrendingUp className="h-6 w-6 text-secondary" />
            Personalized Study Tips
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tips.map((tip, idx) => (
              <div key={idx} className="p-4 bg-secondary/5 rounded-lg border border-secondary/20">
                <h3 className="font-semibold text-secondary mb-2">{tip.category}</h3>
                <p className="text-sm text-muted-foreground">{tip.tip_text}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Question Review */}
      <Card className="glass p-6 border-primary/20">
        <h2 className="text-2xl font-bold mb-6">Question Review</h2>
        <div className="space-y-6">
          {results.map((result, idx) => {
            const options = [
              { key: 'A', value: result.option_a },
              { key: 'B', value: result.option_b },
              { key: 'C', value: result.option_c },
              { key: 'D', value: result.option_d },
            ];

            return (
              <div key={idx} className="p-4 bg-background/50 rounded-lg border border-border">
                <div className="flex items-start gap-3 mb-3">
                  {result.is_correct ? (
                    <CheckCircle2 className="h-6 w-6 text-green-500 flex-shrink-0 mt-1" />
                  ) : (
                    <XCircle className="h-6 w-6 text-red-500 flex-shrink-0 mt-1" />
                  )}
                  <div className="flex-1">
                    <h3 className="font-semibold mb-2">{result.question_text}</h3>
                    <div className="space-y-2 text-sm">
                      {options.map(option => (
                        <div
                          key={option.key}
                          className={`p-2 rounded ${
                            option.key === result.correct_answer
                              ? 'bg-green-500/10 border border-green-500/50'
                              : option.key === result.user_answer && !result.is_correct
                              ? 'bg-red-500/10 border border-red-500/50'
                              : 'bg-muted/30'
                          }`}
                        >
                          <span className="font-bold mr-2">{option.key}.</span>
                          {option.value}
                          {option.key === result.correct_answer && (
                            <span className="ml-2 text-green-500 text-xs font-semibold">✓ Correct</span>
                          )}
                          {option.key === result.user_answer && !result.is_correct && (
                            <span className="ml-2 text-red-500 text-xs font-semibold">✗ Your answer</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="flex gap-4 mt-8 justify-center">
        <Link to="/progress">
          <Button variant="outline" className="border-primary/20">
            View All Progress
          </Button>
        </Link>
        <Link to="/materials">
          <Button className="bg-gradient-to-r from-primary to-primary-glow">
            Back to Materials
          </Button>
        </Link>
      </div>
    </div>
  );
}
