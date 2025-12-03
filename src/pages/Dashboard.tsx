import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FileText, TrendingUp, Lightbulb, Upload, Loader2, Trophy, Star, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';

interface DashboardStats {
  totalMaterials: number;
  totalAnalyses: number;
  avgScore: number;
  recentTips: Array<{ tip_text: string; category: string }>;
}

function getPerformanceLevel(score: number): { label: string; color: string; icon: typeof Trophy; bgColor: string; borderColor: string } {
  if (score <= 50) {
    return { 
      label: 'Beginner', 
      color: 'text-red-400', 
      icon: BookOpen,
      bgColor: 'bg-red-500/10',
      borderColor: 'border-red-500/20'
    };
  } else if (score <= 80) {
    return { 
      label: 'Average', 
      color: 'text-yellow-400', 
      icon: Star,
      bgColor: 'bg-yellow-500/10',
      borderColor: 'border-yellow-500/20'
    };
  } else {
    return { 
      label: 'Topper', 
      color: 'text-green-400', 
      icon: Trophy,
      bgColor: 'bg-green-500/10',
      borderColor: 'border-green-500/20'
    };
  }
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      if (!user) return;

      try {
        // Fetch total materials
        const { count: materialsCount } = await supabase
          .from('study_materials')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id);

        // Fetch analyses with scores
        const { data: analyses } = await supabase
          .from('analyses')
          .select('score')
          .eq('user_id', user.id);

        // Fetch recent tips
        const { data: tips } = await supabase
          .from('study_tips')
          .select('tip_text, category')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(3);

        const avgScore = analyses && analyses.length > 0
          ? Math.round(analyses.reduce((sum, a) => sum + (a.score || 0), 0) / analyses.length)
          : 0;

        setStats({
          totalMaterials: materialsCount || 0,
          totalAnalyses: analyses?.length || 0,
          avgScore,
          recentTips: tips || [],
        });
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [user]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const performance = getPerformanceLevel(stats?.avgScore || 0);
  const PerformanceIcon = performance.icon;

  return (
    <div className="p-8 space-y-8 animate-in">
      <div>
        <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent mb-2">
          Welcome Back!
        </h1>
        <p className="text-muted-foreground">Ready to continue your learning journey?</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="glass hover-lift p-6 border-primary/20">
          <div className="flex items-center justify-between mb-4">
            <FileText className="h-8 w-8 text-primary" />
            <span className="text-3xl font-bold text-primary">{stats?.totalMaterials}</span>
          </div>
          <h3 className="font-semibold">Study Materials</h3>
          <p className="text-sm text-muted-foreground">Total uploaded</p>
        </Card>

        <Card className="glass hover-lift p-6 border-secondary/20">
          <div className="flex items-center justify-between mb-4">
            <TrendingUp className="h-8 w-8 text-secondary" />
            <span className="text-3xl font-bold text-secondary">{stats?.totalAnalyses}</span>
          </div>
          <h3 className="font-semibold">Analyses</h3>
          <p className="text-sm text-muted-foreground">Completed</p>
        </Card>

        <Card className="glass hover-lift p-6 border-primary/20">
          <div className="flex items-center justify-between mb-4">
            <Lightbulb className="h-8 w-8 text-primary" />
            <span className="text-3xl font-bold text-primary">{stats?.avgScore}%</span>
          </div>
          <h3 className="font-semibold">Average Score</h3>
          <p className="text-sm text-muted-foreground">Overall performance</p>
        </Card>

        {/* Performance Level Card */}
        <Card className={`glass hover-lift p-6 ${performance.borderColor} border`}>
          <div className="flex items-center justify-between mb-4">
            <PerformanceIcon className={`h-8 w-8 ${performance.color}`} />
            <Badge className={`${performance.bgColor} ${performance.color} border ${performance.borderColor} text-sm px-3 py-1`}>
              {performance.label}
            </Badge>
          </div>
          <h3 className="font-semibold">Performance Level</h3>
          <p className="text-sm text-muted-foreground">
            {stats?.avgScore === 0 ? 'Take a quiz to see' : 'Based on avg score'}
          </p>
        </Card>
      </div>

      {stats?.recentTips && stats.recentTips.length > 0 && (
        <Card className="glass p-6 border-secondary/20">
          <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
            <Lightbulb className="h-6 w-6 text-secondary" />
            Personalized Study Tips
          </h2>
          <div className="space-y-4">
            {stats.recentTips.map((tip, index) => (
              <div key={index} className="p-4 bg-secondary/5 rounded-lg border border-secondary/20">
                <span className="text-xs font-semibold text-secondary uppercase">{tip.category}</span>
                <p className="mt-1 text-sm">{tip.tip_text}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="flex justify-center">
        <Link to="/upload">
          <Button size="lg" className="bg-gradient-to-r from-primary to-primary-glow hover:shadow-lg hover:shadow-primary/50 transition-all">
            <Upload className="h-5 w-5 mr-2" />
            Upload New Material
          </Button>
        </Link>
      </div>
    </div>
  );
}
