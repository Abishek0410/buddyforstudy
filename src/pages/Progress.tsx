import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Loader2, TrendingUp, Award, Target } from 'lucide-react';
import { toast } from 'sonner';

interface Analysis {
  id: string;
  summary: string;
  knowledge_level: string;
  score: number;
  created_at: string;
  study_materials: {
    title: string;
  };
}

export default function Progress() {
  const { user } = useAuth();
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ avgScore: 0, totalAnalyses: 0 });

  useEffect(() => {
    const fetchProgress = async () => {
      if (!user) return;

      try {
        const { data, error } = await supabase
          .from('analyses')
          .select('*, study_materials(title)')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        if (error) throw error;

        const analysesData = data || [];
        setAnalyses(analysesData);

        const avgScore = analysesData.length > 0
          ? Math.round(analysesData.reduce((sum, a) => sum + (a.score || 0), 0) / analysesData.length)
          : 0;

        setStats({
          avgScore,
          totalAnalyses: analysesData.length
        });
      } catch (error: any) {
        console.error('Error fetching progress:', error);
        toast.error('Failed to load progress data');
      } finally {
        setLoading(false);
      }
    };

    fetchProgress();
  }, [user]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-8 animate-in">
      <div className="mb-8">
        <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent mb-2">
          Your Progress
        </h1>
        <p className="text-muted-foreground">Track your learning journey and achievements</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card className="glass hover-lift p-6 border-primary/20">
          <div className="flex items-center justify-between mb-4">
            <Award className="h-8 w-8 text-primary" />
            <span className="text-3xl font-bold text-primary">{stats.avgScore}%</span>
          </div>
          <h3 className="font-semibold">Average Score</h3>
          <p className="text-sm text-muted-foreground">Across all assessments</p>
        </Card>

        <Card className="glass hover-lift p-6 border-secondary/20">
          <div className="flex items-center justify-between mb-4">
            <TrendingUp className="h-8 w-8 text-secondary" />
            <span className="text-3xl font-bold text-secondary">{stats.totalAnalyses}</span>
          </div>
          <h3 className="font-semibold">Total Analyses</h3>
          <p className="text-sm text-muted-foreground">Materials studied</p>
        </Card>

        <Card className="glass hover-lift p-6 border-primary/20">
          <div className="flex items-center justify-between mb-4">
            <Target className="h-8 w-8 text-primary" />
            <span className="text-3xl font-bold text-primary">
              {analyses.filter(a => a.knowledge_level === 'Advanced').length}
            </span>
          </div>
          <h3 className="font-semibold">Advanced Topics</h3>
          <p className="text-sm text-muted-foreground">Mastered subjects</p>
        </Card>
      </div>

      <Card className="glass p-6 border-primary/20">
        <h2 className="text-2xl font-bold mb-6">Recent Analyses</h2>
        
        {analyses.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted-foreground">No analyses yet. Upload a material to get started!</p>
          </div>
        ) : (
          <div className="space-y-4">
            {analyses.map((analysis) => (
              <div key={analysis.id} className="p-4 bg-secondary/5 rounded-lg border border-secondary/20 hover-lift">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-semibold">{analysis.study_materials.title}</h3>
                  <span className={`text-xs font-semibold px-3 py-1 rounded-full ${
                    analysis.knowledge_level === 'Advanced' ? 'bg-primary/20 text-primary' :
                    analysis.knowledge_level === 'Intermediate' ? 'bg-secondary/20 text-secondary' :
                    'bg-muted text-muted-foreground'
                  }`}>
                    {analysis.knowledge_level}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mb-2 line-clamp-2">{analysis.summary}</p>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground">
                    {new Date(analysis.created_at).toLocaleDateString()}
                  </span>
                  <span className="font-semibold text-primary">Score: {analysis.score}%</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
