import { Instagram, Mail, User } from 'lucide-react';

interface FooterProps {
  className?: string;
}

export function Footer({ className = '' }: FooterProps) {
  return (
    <footer className={`w-full py-8 mt-16 border-t border-primary/10 bg-background/50 backdrop-blur-sm ${className}`}>
      <div className="container mx-auto px-4">
        <div className="flex flex-col md:flex-row items-center justify-center gap-6 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            <span>Abishek N N</span>
          </div>
          
          <div className="hidden md:block w-px h-4 bg-primary/20" />
          
          <a 
            href="mailto:abisheknnask@gmail.com" 
            className="flex items-center gap-2 hover:text-primary transition-colors"
          >
            <Mail className="h-4 w-4 text-secondary" />
            <span>abisheknnask@gmail.com</span>
          </a>
          
          <div className="hidden md:block w-px h-4 bg-primary/20" />
          
          <a 
            href="https://instagram.com/abishek._.0410" 
            target="_blank" 
            rel="noopener noreferrer"
            className="flex items-center gap-2 hover:text-primary transition-colors"
          >
            <Instagram className="h-4 w-4 text-secondary" />
            <span>abishek._.0410</span>
          </a>
        </div>
        
        <p className="text-center text-xs text-muted-foreground/60 mt-4">
          © {new Date().getFullYear()} StudyBuddy. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
