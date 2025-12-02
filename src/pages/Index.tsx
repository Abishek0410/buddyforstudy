import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { GraduationCap, Sparkles, Brain, TrendingUp, Target } from 'lucide-react';
import { Footer } from '@/components/Footer';

const Index = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/10 flex flex-col">
      <nav className="container mx-auto px-4 py-6 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-8 w-8 text-primary" />
          <span className="text-2xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            StudyBuddy
          </span>
        </div>
        <Link to="/auth">
          <Button variant="outline" className="border-primary/20 hover:bg-primary/10">
            Get Started
          </Button>
        </Link>
      </nav>

      <main className="container mx-auto px-4 py-20 flex-1">
        <div className="text-center max-w-4xl mx-auto mb-16 animate-in">
          <div className="flex items-center justify-center gap-2 mb-6">
            <Sparkles className="h-12 w-12 text-secondary animate-pulse" />
          </div>
          <h1 className="text-6xl font-bold mb-6 bg-gradient-to-r from-primary via-secondary to-primary bg-clip-text text-transparent">
            Your AI-Powered Learning Companion
          </h1>
          <p className="text-xl text-muted-foreground mb-8">
            Upload your study materials and let AI transform them into personalized quizzes, summaries, and insights
          </p>
          <Link to="/auth">
            <Button size="lg" className="bg-gradient-to-r from-primary to-primary-glow hover:shadow-lg hover:shadow-primary/50 transition-all text-lg px-8 py-6">
              Start Learning Now
            </Button>
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          <div className="glass p-8 rounded-2xl hover-lift border-primary/20">
            <Brain className="h-12 w-12 text-primary mb-4" />
            <h3 className="text-xl font-bold mb-3">AI Analysis</h3>
            <p className="text-muted-foreground">
              Advanced AI summarizes your materials and generates targeted questions
            </p>
          </div>

          <div className="glass p-8 rounded-2xl hover-lift border-secondary/20">
            <Target className="h-12 w-12 text-secondary mb-4" />
            <h3 className="text-xl font-bold mb-3">Personalized Tips</h3>
            <p className="text-muted-foreground">
              Get custom study recommendations based on your performance
            </p>
          </div>

          <div className="glass p-8 rounded-2xl hover-lift border-primary/20">
            <TrendingUp className="h-12 w-12 text-primary mb-4" />
            <h3 className="text-xl font-bold mb-3">Track Progress</h3>
            <p className="text-muted-foreground">
              Monitor your knowledge growth and identify areas for improvement
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default Index;
