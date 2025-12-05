import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';

interface Question {
  id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  question_order: number;
}

interface Analysis {
  id: string;
  material_id: string;
  study_materials: {
    title: string;
  };
}

export default function Quiz() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const analysisId = searchParams.get('analysis');

  const [loading, setLoading] = useState(true);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [showFeedback, setShowFeedback] = useState(false);

  useEffect(() => {
    const fetchQuiz = async () => {
      if (!user || !analysisId) {
        toast.error('Invalid quiz session');
        navigate('/materials');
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

        // Fetch questions
        const { data: questionsData, error: questionsError } = await supabase
          .from('questions')
          .select('*')
          .eq('analysis_id', analysisId)
          .order('question_order');

        if (questionsError) throw questionsError;
        setQuestions(questionsData || []);
      } catch (error: any) {
        console.error('Error fetching quiz:', error);
        toast.error('Failed to load quiz');
        navigate('/materials');
      } finally {
        setLoading(false);
      }
    };

    fetchQuiz();
  }, [user, analysisId, navigate]);

  const handleSelectOption = (option: string) => {
    if (showFeedback) return;
    setSelectedOption(option);
  };

  const handleConfirmAnswer = () => {
    if (!selectedOption) {
      toast.error('Please select an answer');
      return;
    }

    const currentQuestion = questions[currentIndex];
    setAnswers(prev => ({
      ...prev,
      [currentQuestion.id]: selectedOption
    }));
    setShowFeedback(true);
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setSelectedOption('');
      setShowFeedback(false);
    } else {
      handleSubmitQuiz();
    }
  };

  const handleSubmitQuiz = async () => {
    try {
      // Calculate results
      let correctCount = 0;
      const answerRecords = [];

      for (const question of questions) {
        const userAnswer = answers[question.id];
        const isCorrect = userAnswer === question.correct_answer;
        if (isCorrect) correctCount++;

        answerRecords.push({
          user_id: user!.id,
          question_id: question.id,
          user_answer: userAnswer,
          is_correct: isCorrect
        });
      }

      // Insert answers
      const { error: answersError } = await supabase
        .from('answers')
        .insert(answerRecords);

      if (answersError) throw answersError;

      // Calculate score and knowledge level
      const score = Math.round((correctCount / questions.length) * 100);
      let knowledgeLevel = 'Beginner';
      if (score >= 80) knowledgeLevel = 'Advanced';
      else if (score >= 60) knowledgeLevel = 'Intermediate';

      // Update analysis with score and knowledge level
      const { error: updateError } = await supabase
        .from('analyses')
        .update({ score, knowledge_level: knowledgeLevel })
        .eq('id', analysisId);

      if (updateError) throw updateError;

      toast.success('Quiz completed!');
      navigate(`/results?analysis=${analysisId}`);
    } catch (error: any) {
      console.error('Error submitting quiz:', error);
      toast.error('Failed to submit quiz');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="p-8">
        <Card className="glass p-12 text-center border-primary/20">
          <p className="text-muted-foreground">No questions available for this quiz.</p>
          <Button onClick={() => navigate('/materials')} className="mt-4">
            Back to Materials
          </Button>
        </Card>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const options = [
    { key: 'A', value: currentQuestion.option_a },
    { key: 'B', value: currentQuestion.option_b },
    { key: 'C', value: currentQuestion.option_c },
    { key: 'D', value: currentQuestion.option_d },
  ];

  return (
    <div className="p-8 animate-in max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent mb-2">
          {analysis?.study_materials.title}
        </h1>
        <p className="text-muted-foreground">
          Question {currentIndex + 1} of {questions.length}
        </p>
      </div>

      <Card className="glass p-8 border-primary/20 mb-6">
        <div className="mb-8">
          <div className="flex gap-2 mb-6">
            {questions.map((_, idx) => (
              <div
                key={idx}
                className={`h-2 flex-1 rounded-full transition-all ${
                  idx < currentIndex
                    ? 'bg-primary'
                    : idx === currentIndex
                    ? 'bg-primary/50'
                    : 'bg-muted'
                }`}
              />
            ))}
          </div>

          <h2 className="text-2xl md:text-3xl font-semibold mb-8 leading-relaxed tracking-tight">{currentQuestion.question_text}</h2>

          <div className="space-y-4">
            {options.map((option) => {
              const isSelected = selectedOption === option.key;
              const isCorrect = option.key === currentQuestion.correct_answer;
              
              let buttonClass = 'w-full text-left p-5 border-2 rounded-xl transition-all hover:border-primary/50';
              
              if (showFeedback) {
                if (isCorrect) {
                  buttonClass += ' border-green-500 bg-green-500/10';
                } else if (isSelected && !isCorrect) {
                  buttonClass += ' border-red-500 bg-red-500/10';
                } else {
                  buttonClass += ' border-border';
                }
              } else if (isSelected) {
                buttonClass += ' border-primary bg-primary/10';
              } else {
                buttonClass += ' border-border hover:bg-muted/50';
              }

              return (
                <button
                  key={option.key}
                  onClick={() => handleSelectOption(option.key)}
                  disabled={showFeedback}
                  className={buttonClass}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <span className="font-bold text-primary text-lg">{option.key}.</span>
                      <span className="text-base md:text-lg leading-relaxed">{option.value}</span>
                    </div>
                    {showFeedback && isCorrect && (
                      <CheckCircle2 className="h-6 w-6 text-green-500" />
                    )}
                    {showFeedback && isSelected && !isCorrect && (
                      <XCircle className="h-6 w-6 text-red-500" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-3">
          {!showFeedback ? (
            <Button
              onClick={handleConfirmAnswer}
              disabled={!selectedOption}
              className="bg-gradient-to-r from-primary to-primary-glow"
            >
              Confirm Answer
            </Button>
          ) : (
            <Button
              onClick={handleNext}
              className="bg-gradient-to-r from-secondary to-secondary-glow"
            >
              {currentIndex < questions.length - 1 ? 'Next Question' : 'Finish Quiz'}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
