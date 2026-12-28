import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { User, Briefcase, FileText, Bell, BarChart3, Settings, Video, Wallet, Bookmark, Search, Package, Users, FolderKanban, Timer, Award, Bot, PlusCircle, Target, Bug, HelpCircle, ShieldAlert, Crown, BookOpen, MessageCircle } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { useRoleFeatures } from "@/hooks/useRoleFeatures";
import { Badge } from "@/components/ui/badge";
import BugReportDialog from "@/components/BugReportDialog";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/hooks/useLanguage";

interface MoreMenuDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const MoreMenuDrawer = ({ open, onOpenChange }: MoreMenuDrawerProps) => {
  const navigate = useNavigate();
  const { mode, isFreelancer, isClient } = useRoleFeatures();
  const { t } = useLanguage();
  const itemTranslations: Record<string, string> = {
    Dashboard: 'dashboard.title', Notifications: 'settings.notifications', Profile: 'profile.myProfile',
    Wallet: 'wallet.balance', Search: 'action.search', 'Post a Job': 'jobs.postJob',
    'Find Jobs': 'jobs.myJobs', Settings: 'settings.title', Business: 'dashboard.business'
  };
  const [showBugReport, setShowBugReport] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const { data } = await supabase.rpc('has_admin_access');
        setIsAdmin(!!data);
      } catch { setIsAdmin(false); }
    };
    if (open) checkAdmin();
  }, [open]);

  const modeLabel = mode === 'freelancer' ? 'Freelancer' : mode === 'client' ? 'Client' : 'Freelancer & Client';
  const modeColor = mode === 'freelancer' ? 'bg-emerald-500' : mode === 'client' ? 'bg-blue-500' : 'bg-purple-500';

  const primaryItems = [
    { icon: Crown, label: "Go Premium", path: "/premium", color: "text-amber-500", description: "Unlock all features", forRoles: ['freelancer', 'client', 'both'] },
    { icon: BarChart3, label: "Dashboard", path: "/dashboard", color: "text-primary", description: "Analytics & insights", forRoles: ['freelancer', 'both'] },
    { icon: Target, label: "My Promotions", path: "/my-promotions", color: "text-primary", description: "Manage boosts and ad drafts", forRoles: ['freelancer', 'client', 'both'] },
    { icon: Target, label: "Hiring Hub", path: "/client-dashboard", color: "text-blue-500", description: "Manage your hires", forRoles: ['client', 'both'] },
    { icon: Bell, label: "Notifications", path: "/notifications", color: "text-rose-500", description: "All your alerts", forRoles: ['freelancer', 'client', 'both'] },
    { icon: User, label: "Profile", path: "/profile", color: "text-blue-500", description: "Your profile", forRoles: ['freelancer', 'client', 'both'] },
    { icon: Wallet, label: "Wallet", path: "/wallet", color: "text-emerald-500", description: "Balance & transactions", forRoles: ['freelancer', 'client', 'both'] },
    { icon: ShieldAlert, label: "SafePay & Payments", path: "/payments", color: "text-primary", description: "Escrow and payment management", forRoles: ['freelancer', 'client', 'both'] },
    { icon: Package, label: "Mini Apps & Tools", path: "/mini-apps", color: "text-cyan-500", description: "Explore platform tools", forRoles: ['freelancer', 'client', 'both'] },
    { icon: Bookmark, label: "Saved Items", path: "/bookmarks", color: "text-amber-500", description: "Jobs, experts, courses", forRoles: ['freelancer', 'client', 'both'] },
    { icon: Search, label: "Search", path: "/search", color: "text-cyan-500", description: "Find anything", forRoles: ['freelancer', 'client', 'both'] },
  ];

  // Freelancer-focused items (removed Contests, Sell Products - now in Apps)
  const freelancerItems = [
    { icon: Briefcase, label: "My Gigs", path: "/my-gigs", color: "text-purple-500", description: "Manage your services" },
    { icon: Search, label: "Find Jobs", path: "/jobs", color: "text-blue-500", description: "Browse job listings" },
    { icon: Video, label: "Expert Classes", path: "/expert-class/manage", color: "text-indigo-500", description: "Teach live classes" },
    { icon: Award, label: "Get Verified", path: "/expert-verification", color: "text-primary", description: "Earn badges" },
    { icon: Timer, label: "Work Diary", path: "/work-diary", color: "text-teal-500", description: "Track your time" },
  ];

  // Client-focused items (removed Run Contest - now in Apps)
  const clientItems = [
    { icon: PlusCircle, label: "Post a Job", path: "/post-job", color: "text-emerald-500", description: "Hire freelancers" },
    { icon: Users, label: "Find Experts", path: "/experts", color: "text-blue-500", description: "Browse talent" },
  ];

  const sharedBusinessItems = [
    { icon: MessageCircle, label: "Chat", path: "/chat", color: "text-primary" },
    { icon: Package, label: "My Orders", path: "/orders", color: "text-teal-500" },
    { icon: FolderKanban, label: "WorkRooms", path: "/workrooms", color: "text-cyan-500" },
    { icon: Users, label: "Connections", path: "/connections", color: "text-indigo-500" },
  ];

  // Removed: Referrals, Leaderboard, Donations, Loan, Emergency, Sell Products (moved to Apps)
  const otherItems = [
    { icon: BookOpen, label: "Blog", path: "/blog", color: "text-primary", forRoles: ['freelancer', 'client', 'both'] },
    { icon: HelpCircle, label: "Help Center", path: "/help", color: "text-blue-500", forRoles: ['freelancer', 'client', 'both'] },
    { icon: Settings, label: "Settings", path: "/settings", color: "text-muted-foreground", forRoles: ['freelancer', 'client', 'both'] },
  ];

  const handleNavigation = (path: string) => {
    navigate(path);
    onOpenChange(false);
  };

  const filterByRole = (items: any[]) => {
    return items.filter(item => {
      if (!item.forRoles) return true;
      if (mode === 'both') return true;
      return item.forRoles.includes(mode) || item.forRoles.includes('both');
    });
  };

  const renderItem = (item: any, withDescription = true) => (
    <button
      key={item.path + item.label}
      onClick={() => handleNavigation(item.path)}
      className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-accent transition-colors"
    >
      <div className={`p-2 rounded-lg bg-primary/10 ${item.color}`}>
        <item.icon className="h-5 w-5" />
      </div>
      <div className="text-left">
        <span className="text-sm font-medium block">{itemTranslations[item.label] ? t(itemTranslations[item.label]) : item.label}</span>
        {withDescription && item.description && (
          <span className="text-xs text-muted-foreground">{item.description}</span>
        )}
      </div>
    </button>
  );

  const renderSimpleItem = (item: any) => (
    <button
      key={item.path + item.label}
      onClick={() => handleNavigation(item.path)}
      className="w-full flex items-center gap-4 p-3 rounded-lg hover:bg-accent transition-colors"
    >
      <item.icon className={`h-5 w-5 ${item.color}`} />
      <span className="text-sm font-medium">{item.label}</span>
    </button>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[300px] sm:w-[380px] overflow-y-auto">
        <SheetHeader>
          <div className="flex items-center justify-between">
            <SheetTitle>{t('nav.more')}</SheetTitle>
            <Badge className={`${modeColor} text-white text-xs`}>
              {modeLabel}
            </Badge>
          </div>
        </SheetHeader>
        
        <div className="mt-6 space-y-6">
          {/* Primary Actions */}
          <div className="space-y-1">
            {filterByRole(primaryItems).map(item => renderItem(item))}
          </div>

          <Separator />

          {/* Freelancer Section */}
          {isFreelancer && (
            <>
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-3">
                  Freelancer Tools
                </h3>
                <div className="space-y-1">
                  {freelancerItems.map(item => renderItem(item))}
                </div>
              </div>
              <Separator />
            </>
          )}

          {/* Client Section */}
          {isClient && (
            <>
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-3">
                  Hiring Tools
                </h3>
                <div className="space-y-1">
                  {clientItems.map(item => renderItem(item))}
                </div>
              </div>
              <Separator />
            </>
          )}

          {/* Shared Business Items */}
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-3">{t('dashboard.business')}</h3>
            <div className="space-y-1">
              {sharedBusinessItems.map(item => renderSimpleItem(item))}
            </div>
          </div>

          <Separator />

          {/* Other */}
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-3">{t('nav.more')}</h3>
            <div className="space-y-1">
              {filterByRole(otherItems).map(item => renderSimpleItem(item))}
              
              {/* Bug Report */}
              <button
                onClick={() => {
                  setShowBugReport(true);
                  onOpenChange(false);
                }}
                className="w-full flex items-center gap-4 p-3 rounded-lg hover:bg-accent transition-colors"
              >
                <Bug className="h-5 w-5 text-destructive" />
                <span className="text-sm font-medium">Report a Bug</span>
              </button>
              
              {/* Admin Panel */}
              {isAdmin && (
                <button
                  onClick={() => handleNavigation('/admin/dashboard')}
                  className="w-full flex items-center gap-4 p-3 rounded-lg hover:bg-accent transition-colors"
                >
                  <ShieldAlert className="h-5 w-5 text-primary" />
                  <span className="text-sm font-medium">Admin Panel</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </SheetContent>
      
      <BugReportDialog 
        isOpen={showBugReport} 
        onOpenChange={setShowBugReport} 
      />
    </Sheet>
  );
};
