import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FileText, Loader2, Trash2, Brain, BookOpen } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { SummaryModal } from '@/components/SummaryModal';

interface Material {
  id: string;
  title: string;
  file_name: string;
  file_path: string;
  file_type: string;
  upload_date: string;
  analyses?: Array<{ 
    id: string;
    summary?: string;
    questions: Array<{ id: string }>;
  }>;
}

interface SummaryData {
  title: string;
  overview: string;
  topics: Array<{
    topic_name: string;
    summary: string;
    key_points: string[];
  }>;
  key_takeaways: string[];
}

export default function Materials() {
  const { user } = useAuth();
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [currentSummary, setCurrentSummary] = useState<SummaryData | null>(null);
  const [currentMaterialTitle, setCurrentMaterialTitle] = useState('');
  const [summaryCache, setSummaryCache] = useState<Record<string, SummaryData>>({});

  useEffect(() => {
    const fetchMaterials = async () => {
      if (!user) return;

      try {
        const { data, error } = await supabase
          .from('study_materials')
          .select('*, analyses(id, summary, questions(id))')
          .eq('user_id', user.id)
          .order('upload_date', { ascending: false });

        if (error) throw error;
        setMaterials(data || []);
      } catch (error: any) {
        console.error('Error fetching materials:', error);
        toast.error('Failed to load materials');
      } finally {
        setLoading(false);
      }
    };

    fetchMaterials();
  }, [user]);

  const handleDelete = async (materialId: string, filePath: string) => {
    try {
      const { error: storageError } = await supabase.storage
        .from('study-materials')
        .remove([filePath]);

      if (storageError) throw storageError;

      const { error: dbError } = await supabase
        .from('study_materials')
        .delete()
        .eq('id', materialId);

      if (dbError) throw dbError;

      setMaterials(materials.filter(m => m.id !== materialId));
      // Clear from cache
      setSummaryCache(prev => {
        const newCache = { ...prev };
        delete newCache[materialId];
        return newCache;
      });
      toast.success('Material deleted successfully');
    } catch (error: any) {
      console.error('Delete error:', error);
      toast.error('Failed to delete material');
    }
  };

  const handleViewSummary = async (material: Material) => {
    setCurrentMaterialTitle(material.title);
    setSummaryModalOpen(true);
    
    // Check cache first
    if (summaryCache[material.id]) {
      setCurrentSummary(summaryCache[material.id]);
      return;
    }

    setSummaryLoading(true);
    setCurrentSummary(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      if (!token) {
        throw new Error('Not authenticated');
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-summary`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({ materialId: material.id }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to generate summary');
      }

      if (result.summary) {
        setCurrentSummary(result.summary);
        // Cache the summary
        setSummaryCache(prev => ({
          ...prev,
          [material.id]: result.summary
        }));
      }
    } catch (error: any) {
      console.error('Summary generation error:', error);
      toast.error(error.message || 'Failed to generate summary');
      setSummaryModalOpen(false);
    } finally {
      setSummaryLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-8 animate-in">
      <div className="mb-8 flex justify-between items-center">
        <div>
          <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent mb-2">
            My Materials
          </h1>
          <p className="text-muted-foreground">All your uploaded study materials</p>
        </div>
        <Link to="/upload">
          <Button className="bg-gradient-to-r from-primary to-primary-glow">
            Upload New
          </Button>
        </Link>
      </div>

      {materials.length === 0 ? (
        <Card className="glass p-12 text-center border-primary/20">
          <FileText className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-xl font-semibold mb-2">No materials yet</h3>
          <p className="text-muted-foreground mb-4">Upload your first study material to get started</p>
          <Link to="/upload">
            <Button className="bg-gradient-to-r from-primary to-primary-glow">
              Upload Material
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {materials.map((material) => {
            const hasAnalysis = material.analyses && material.analyses.length > 0;
            const analysisId = hasAnalysis ? material.analyses[0].id : null;
            const hasQuestions = hasAnalysis && material.analyses[0].questions && material.analyses[0].questions.length > 0;
            
            return (
              <Card key={material.id} className="glass hover-lift p-6 border-primary/20">
                <div className="flex items-start justify-between mb-4">
                  <FileText className="h-8 w-8 text-primary" />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDelete(material.id, material.file_path)}
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <h3 className="font-semibold mb-2 line-clamp-2">{material.title}</h3>
                <p className="text-sm text-muted-foreground mb-1">{material.file_name}</p>
                <p className="text-xs text-muted-foreground mb-4">
                  Uploaded {new Date(material.upload_date).toLocaleDateString()}
                </p>
                
                <div className="space-y-2.5">
                  {/* View Summary Button - Always available */}
                  <Button 
                    className="w-full bg-gradient-to-r from-primary/80 to-secondary/80" 
                    size="sm"
                    onClick={() => handleViewSummary(material)}
                  >
                    <BookOpen className="h-4 w-4 mr-2" />
                    View Summary
                  </Button>

                  {/* Quiz Button */}
                  {hasQuestions ? (
                    <Link to={`/quiz?analysis=${analysisId}`}>
                      <Button className="w-full bg-gradient-to-r from-secondary to-secondary-glow" size="sm">
                        <Brain className="h-4 w-4 mr-2" />
                        Take Quiz
                      </Button>
                    </Link>
                  ) : hasAnalysis ? (
                    <Button disabled className="w-full" size="sm" variant="outline">
                      Generating questions...
                    </Button>
                  ) : (
                    <Button disabled className="w-full" size="sm" variant="outline">
                      Analysis in progress...
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <SummaryModal
        open={summaryModalOpen}
        onOpenChange={setSummaryModalOpen}
        summary={currentSummary}
        materialTitle={currentMaterialTitle}
        loading={summaryLoading}
      />
    </div>
  );
}
