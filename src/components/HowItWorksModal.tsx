import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Upload, Brain, Trophy, Target, BookOpen, HelpCircle } from 'lucide-react';

interface HowItWorksModalProps {
  trigger?: React.ReactNode;
}

export function HowItWorksModal({ trigger }: HowItWorksModalProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" className="border-primary/20 hover:bg-primary/10">
            <HelpCircle className="h-4 w-4 mr-2" />
            Learn How It Works
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[85vh] bg-background/95 backdrop-blur-xl border-primary/20">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-primary" />
            How StudyBuddy Works
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="h-[60vh] pr-4">
          <div className="space-y-6">
            {/* Step 1: Upload */}
            <div className="glass p-5 rounded-xl border-primary/20">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-lg bg-primary/10">
                  <Upload className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-primary mb-2">1. Upload Study Materials</h3>
                  <p className="text-sm text-muted-foreground mb-2">
                    Start by uploading your study materials in PDF, DOCX, or TXT format.
                  </p>
                  <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                    <li>Navigate to the Upload section from the dashboard</li>
                    <li>Drag and drop or click to select your file</li>
                    <li>Give your material a descriptive title</li>
                    <li>Click upload and wait for processing</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Step 2: AI Analysis */}
            <div className="glass p-5 rounded-xl border-secondary/20">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-lg bg-secondary/10">
                  <Brain className="h-6 w-6 text-secondary" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-secondary mb-2">2. AI-Powered Analysis</h3>
                  <p className="text-sm text-muted-foreground mb-2">
                    Our AI automatically analyzes your content and generates personalized quizzes.
                  </p>
                  <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                    <li>AI extracts key concepts and topics</li>
                    <li>Generates 10-20 multiple choice questions</li>
                    <li>Creates topic-wise summaries on demand</li>
                    <li>Provides personalized study tips</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Step 3: Take Quiz */}
            <div className="glass p-5 rounded-xl border-primary/20">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-lg bg-primary/10">
                  <Target className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-primary mb-2">3. Take the Quiz</h3>
                  <p className="text-sm text-muted-foreground mb-2">
                    Test your knowledge with AI-generated quizzes based on your materials.
                  </p>
                  <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                    <li>Navigate through questions one by one</li>
                    <li>Select your answer from 4 options</li>
                    <li>Submit when you've answered all questions</li>
                    <li>Get instant feedback on your performance</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Step 4: Scoring System */}
            <div className="glass p-5 rounded-xl border-secondary/20">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-lg bg-secondary/10">
                  <Trophy className="h-6 w-6 text-secondary" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-secondary mb-2">4. Scoring & Performance Levels</h3>
                  <p className="text-sm text-muted-foreground mb-2">
                    Your quiz results determine your performance level and help track progress.
                  </p>
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center gap-3 p-2 rounded-lg bg-red-500/10 border border-red-500/20">
                      <span className="text-sm font-medium text-red-400">≤ 50%</span>
                      <span className="text-sm text-muted-foreground">→ Beginner - Keep studying!</span>
                    </div>
                    <div className="flex items-center gap-3 p-2 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
                      <span className="text-sm font-medium text-yellow-400">51% - 80%</span>
                      <span className="text-sm text-muted-foreground">→ Average - Good progress!</span>
                    </div>
                    <div className="flex items-center gap-3 p-2 rounded-lg bg-green-500/10 border border-green-500/20">
                      <span className="text-sm font-medium text-green-400">&gt; 80%</span>
                      <span className="text-sm text-muted-foreground">→ Topper - Excellent work!</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Results Display */}
            <div className="glass p-5 rounded-xl border-primary/20">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-lg bg-primary/10">
                  <BookOpen className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-primary mb-2">5. View Results & Progress</h3>
                  <p className="text-sm text-muted-foreground mb-2">
                    Track your learning journey with detailed results and progress tracking.
                  </p>
                  <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                    <li>See your score and correct/incorrect answers</li>
                    <li>Review explanations for each question</li>
                    <li>Track your average score over time</li>
                    <li>Get personalized study recommendations</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
