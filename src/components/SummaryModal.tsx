import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { BookOpen, Lightbulb, CheckCircle } from 'lucide-react';

interface Topic {
  topic_name: string;
  summary: string;
  key_points: string[];
}

interface SummaryData {
  title: string;
  overview: string;
  topics: Topic[];
  key_takeaways: string[];
}

interface SummaryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: SummaryData | null;
  materialTitle: string;
  loading?: boolean;
}

export function SummaryModal({ open, onOpenChange, summary, materialTitle, loading }: SummaryModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] bg-background/95 backdrop-blur-xl border-primary/20">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-primary" />
            {loading ? 'Generating Summary...' : materialTitle}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 space-y-4">
            <div className="h-12 w-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-muted-foreground">Analyzing content and generating topic-wise summary...</p>
            <p className="text-xs text-muted-foreground">This may take a moment for larger documents</p>
          </div>
        ) : summary ? (
          <ScrollArea className="h-[60vh] pr-4">
            <div className="space-y-6">
              {/* Overview */}
              <div className="glass p-4 rounded-lg border-primary/20">
                <h3 className="font-semibold text-primary mb-2">Overview</h3>
                <p className="text-sm text-foreground/90">{summary.overview}</p>
              </div>

              {/* Topics */}
              <div className="space-y-4">
                <h3 className="font-semibold text-lg flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-secondary" />
                  Topics
                </h3>
                {summary.topics.map((topic, index) => (
                  <div key={index} className="glass p-4 rounded-lg border-secondary/20 space-y-3">
                    <Badge variant="secondary" className="bg-secondary/20 text-secondary">
                      {topic.topic_name}
                    </Badge>
                    <p className="text-sm text-foreground/90">{topic.summary}</p>
                    {topic.key_points && topic.key_points.length > 0 && (
                      <ul className="space-y-1">
                        {topic.key_points.map((point, pIndex) => (
                          <li key={pIndex} className="text-sm text-muted-foreground flex items-start gap-2">
                            <CheckCircle className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                            {point}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              {/* Key Takeaways */}
              {summary.key_takeaways && summary.key_takeaways.length > 0 && (
                <div className="glass p-4 rounded-lg border-primary/20">
                  <h3 className="font-semibold text-primary mb-3 flex items-center gap-2">
                    <Lightbulb className="h-5 w-5" />
                    Key Takeaways
                  </h3>
                  <ul className="space-y-2">
                    {summary.key_takeaways.map((takeaway, index) => (
                      <li key={index} className="text-sm text-foreground/90 flex items-start gap-2">
                        <span className="text-secondary font-bold">{index + 1}.</span>
                        {takeaway}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </ScrollArea>
        ) : (
          <div className="flex items-center justify-center py-12">
            <p className="text-muted-foreground">No summary available</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
