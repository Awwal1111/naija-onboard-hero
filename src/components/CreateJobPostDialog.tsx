import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { X, Loader2, Briefcase, MapPin, Calendar, DollarSign, Plus, Sparkles } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { useNigerianStates } from '@/hooks/useNigerianStates';
import { AIWritingAssistant } from '@/components/AIWritingAssistant';
import { usePremiumGate } from '@/hooks/usePremiumGate';
import { looksLikeGigOffer } from '@/lib/jobFilters';
import { useNavigate } from 'react-router-dom';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Crown, ShieldCheck } from 'lucide-react';
import { LocationPicker, type ListingLocationSelection } from '@/components/LocationPicker';
import { useCurrency } from '@/hooks/useCurrency';

interface CreateJobPostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export const CreateJobPostDialog: React.FC<CreateJobPostDialogProps> = ({
  open,
  onOpenChange,
  onSuccess
}) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { states } = useNigerianStates();
  const { isPremium } = usePremiumGate();
  const { getRate, ratesAvailable, rateUpdatedAt } = useCurrency();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [skillInput, setSkillInput] = useState('');
  const [listingLocation, setListingLocation] = useState<ListingLocationSelection | undefined>();

  
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    company_name: '',
    location_state: '',
    location_lga: '',
    location_area: '',
    job_type: 'contract',
    contract_type: 'fixed' as 'fixed' | 'hourly' | 'milestone',
    is_negotiable: false,
    experience_level: 'any',
    budget_min: '',
    budget_max: '',
    required_skills: [] as string[],
    is_remote: false,
    application_deadline: ''
  });

  const jobTypes = ['full-time', 'part-time', 'contract', 'freelance', 'one-time'];
  const experienceLevels = ['any', 'entry', 'intermediate', 'senior', 'expert'];

  const handleInputChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const addSkill = () => {
    if (skillInput.trim() && !formData.required_skills.includes(skillInput.trim())) {
      setFormData(prev => ({
        ...prev,
        required_skills: [...prev.required_skills, skillInput.trim()]
      }));
      setSkillInput('');
    }
  };

  const removeSkill = (skill: string) => {
    setFormData(prev => ({
      ...prev,
      required_skills: prev.required_skills.filter(s => s !== skill)
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast({
        title: "Please log in",
        description: "You need to be logged in to post a job",
        variant: "destructive"
      });
      return;
    }

    if (!formData.title || !formData.description) {
      toast({
        title: "Missing Fields",
        description: "Please fill in the title and description",
        variant: "destructive"
      });
      return;
    }

    if (looksLikeGigOffer({ title: formData.title, description: formData.description })) {
      toast({
        title: "This looks like a service advert",
        description: "Jobs are for hiring. To advertise your own services, create a Gig instead.",
        variant: "destructive"
      });
      return;
    }

    setLoading(true);

    try {
      const { data: inserted, error } = await supabase.from('job_posts').insert({
        user_id: user.id,
        title: formData.title,
        description: formData.description,
        company_name: formData.company_name || null,
        location: listingLocation?.address || [formData.location_area, formData.location_lga, formData.location_state].filter(Boolean).join(', ') || null,
        location_latitude: listingLocation?.lat ?? null,
        location_longitude: listingLocation?.lng ?? null,
        location_country_code: listingLocation?.countryCode ?? null,
        location_country: listingLocation?.country ?? null,
        location_region: listingLocation?.region ?? null,
        location_city: listingLocation?.city ?? null,
        location_locality: listingLocation?.locality ?? null,
        location_source: listingLocation?.source ?? (formData.location_state || formData.location_lga || formData.location_area ? 'manual' : null),
        location_attribution: listingLocation?.attribution ? {
          source: listingLocation.dataSource ?? null,
          text: listingLocation.attribution,
          url: listingLocation.attributionUrl ?? null,
          license: listingLocation.dataLicense ?? null,
        } : null,
        job_type: formData.job_type,
        contract_type: formData.contract_type,
        is_negotiable: formData.is_negotiable,
        experience_level: formData.experience_level,
        budget_min: formData.budget_min ? parseFloat(formData.budget_min) : null,
        budget_max: formData.budget_max ? parseFloat(formData.budget_max) : null,
        required_skills: formData.required_skills.length > 0 ? formData.required_skills : null,
        is_remote: formData.is_remote,
        application_deadline: formData.application_deadline || null,
        status: 'open'
      }).select('id').single();

      if (error) throw error;

      let verdict: { status?: string; reason?: string } = {};
      try {
        const { data } = await supabase.functions.invoke('job-curator', { body: { action: 'screen', job_id: inserted.id } });
        verdict = data || {};
      } catch { /* fail-open: stays pending for admin */ }

      if (verdict.status === 'approved') {
        toast({ title: "Your job is live ✅", description: "Freelancers can now see and apply to it." });
      } else if (verdict.status === 'rejected') {
        toast({ title: "Job not published", description: verdict.reason || "It didn't pass our quality check.", variant: "destructive" });
      } else {
        toast({ title: "Submitted for review ✅", description: "An admin will review it shortly." });
      }


      onOpenChange(false);
      setListingLocation(undefined);
      setFormData({
        title: '',
        description: '',
        company_name: '',
        location_state: '',
        location_lga: '',
        location_area: '',
        job_type: 'contract',
        contract_type: 'fixed',
        is_negotiable: false,
        experience_level: 'any',
        budget_min: '',
        budget_max: '',
        required_skills: [],
        is_remote: false,
        application_deadline: ''
      });
      onSuccess?.();
    } catch (error: any) {
      console.error('Error posting job:', error);
      const raw = error?.message || "Something went wrong";
      toast({ title: "Failed to Post", description: raw, variant: "destructive" });
    } finally {

      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-primary" />
            Post a Job
          </DialogTitle>
          <div className="flex items-center gap-2 pt-2">
            <AIWritingAssistant
              text={formData.description}
              onApply={(text) => handleInputChange('description', text)}
              context="job"
              variant="button"
            />
            <span className="text-xs text-muted-foreground">Let AI help you write</span>
          </div>
        </DialogHeader>

        <Alert>
          <ShieldCheck className="h-4 w-4" />
          <AlertDescription className="text-xs">
            Jobs are reviewed by an admin before going live. Advertising your own services here will be
            rejected — post a <span className="font-medium">Gig</span> instead.
          </AlertDescription>
        </Alert>

        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Title */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Job Title *</label>
            <Input
              value={formData.title}
              onChange={(e) => handleInputChange('title', e.target.value)}
              placeholder="e.g., Need a Logo Designer, Website Developer Wanted"
              required
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">Description *</label>
              <AIWritingAssistant
                text={formData.description}
                onApply={(text) => handleInputChange('description', text)}
                context="job"
                variant="icon"
              />
            </div>
            <Textarea
              value={formData.description}
              onChange={(e) => handleInputChange('description', e.target.value)}
              placeholder="Describe what you need done, requirements, deliverables..."
              className="min-h-[100px]"
              required
            />
          </div>

          {/* Company */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Company/Name</label>
            <Input
              value={formData.company_name}
              onChange={(e) => handleInputChange('company_name', e.target.value)}
              placeholder="Your name or company"
            />
          </div>

          {/* Universal location picker; legacy Nigerian text fields remain below for compatibility */}
          <div className="space-y-3 rounded-lg border p-3">
            <div>
              <label className="text-sm font-medium">Work Location</label>
              <p className="text-xs text-muted-foreground">Search anywhere in the world or choose Use Current Location. Confirm the actual work area, not your private home location.</p>
            </div>
            <LocationPicker value={listingLocation} onChange={setListingLocation} placeholder="Search work location worldwide..." />
            <div className="space-y-1.5">
              <label className="text-sm font-medium">State</label>
              <Select value={formData.location_state} onValueChange={(v) => handleInputChange('location_state', v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select state" />
                </SelectTrigger>
                <SelectContent>
                  {states.map((state) => (
                    <SelectItem key={state.name} value={state.name}>{state.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">LGA</label>
                <Input
                  value={formData.location_lga}
                  onChange={(e) => handleInputChange('location_lga', e.target.value)}
                  placeholder="e.g. Kontagora"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Town / Community</label>
                <Input
                  value={formData.location_area}
                  onChange={(e) => handleInputChange('location_area', e.target.value)}
                  placeholder="e.g. Kontagora town"
                />
              </div>
            </div>
          </div>

          {/* Remote Toggle */}
          <div className="flex items-center justify-between py-2">
            <label className="text-sm font-medium">Remote Work Allowed</label>
            <Switch
              checked={formData.is_remote}
              onCheckedChange={(v) => handleInputChange('is_remote', v)}
            />
          </div>

          {/* Job Type & Experience */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Job Type</label>
              <Select value={formData.job_type} onValueChange={(v) => handleInputChange('job_type', v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {jobTypes.map((type) => (
                    <SelectItem key={type} value={type} className="capitalize">{type.replace('-', ' ')}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Experience Level</label>
              <Select value={formData.experience_level} onValueChange={(v) => handleInputChange('experience_level', v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {experienceLevels.map((level) => (
                    <SelectItem key={level} value={level} className="capitalize">{level}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Client-selected contract terms */}
          <div className="space-y-2 rounded-lg border p-3">
            <label className="text-sm font-medium">Payment arrangement *</label>
            <Select value={formData.contract_type} onValueChange={(v) => handleInputChange('contract_type', v as 'fixed' | 'hourly' | 'milestone')}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="fixed">Fixed price</SelectItem><SelectItem value="hourly">Hourly rate</SelectItem><SelectItem value="milestone">Milestone payments</SelectItem></SelectContent>
            </Select>
            <div className="flex items-center justify-between gap-3">
              <label className="text-sm">Allow applicants to negotiate the budget</label>
              <Switch checked={formData.is_negotiable} onCheckedChange={(v) => handleInputChange('is_negotiable', v)} />
            </div>
          </div>

          {/* Budget */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium flex items-center gap-1">
              <DollarSign className="h-4 w-4" />
              Budget Range (₦)
            </label>
            <div className="grid grid-cols-2 gap-3">
              <Input
                type="number"
                value={formData.budget_min}
                onChange={(e) => handleInputChange('budget_min', e.target.value)}
                placeholder="Min"
                min="0"
              />
              <Input
                type="number"
                value={formData.budget_max}
                onChange={(e) => handleInputChange('budget_max', e.target.value)}
                placeholder="Max"
                min="0"
              />
            </div>
            {(() => {
              const minBudget = formData.budget_min.trim() ? Number(formData.budget_min) : null;
              const maxBudget = formData.budget_max.trim() ? Number(formData.budget_max) : null;
              const hasBudget = (minBudget != null && Number.isFinite(minBudget) && minBudget >= 0)
                || (maxBudget != null && Number.isFinite(maxBudget) && maxBudget >= 0);

              if (!hasBudget) return null;

              const usdtRate = getRate('USDT');
              const formatUsdt = (amount: number) =>
                'USDT ' + (amount / usdtRate).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2
                });
              const hasValidRate = ratesAvailable && Number.isFinite(usdtRate) && usdtRate > 0;
              const minEstimate = minBudget != null && Number.isFinite(minBudget) && minBudget >= 0
                ? formatUsdt(minBudget)
                : null;
              const maxEstimate = maxBudget != null && Number.isFinite(maxBudget) && maxBudget >= 0
                ? formatUsdt(maxBudget)
                : null;

              return (
                <div className="rounded-md border bg-muted/40 p-3 space-y-1.5" aria-live="polite">
                  <p className="text-xs font-medium text-muted-foreground">Estimated budget in USDT</p>
                  {hasValidRate ? (
                    <>
                      <p className="text-sm font-semibold">
                        {minEstimate && maxEstimate
                          ? minEstimate + ' – ' + maxEstimate
                          : minEstimate || maxEstimate}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        1 USDT ≈ ₦{usdtRate.toLocaleString('en-NG', { maximumFractionDigits: 2 })}
                        {rateUpdatedAt ? ' · Rate checked ' + new Date(rateUpdatedAt).toLocaleString() : ''}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      USDT estimate is temporarily unavailable. Your Naira budget will still be saved normally.
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Indicative estimate only. The job budget and payment terms remain in Naira.
                  </p>
                </div>
              );
            })()}
          </div>

          {/* Skills */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Required Skills</label>
            <div className="flex gap-2">
              <Input
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                placeholder="Add a skill"
                onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
              />
              <Button type="button" variant="outline" size="icon" onClick={addSkill}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {formData.required_skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {formData.required_skills.map((skill) => (
                  <Badge key={skill} variant="secondary" className="gap-1">
                    {skill}
                    <X className="h-3 w-3 cursor-pointer" onClick={() => removeSkill(skill)} />
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {/* Deadline */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium flex items-center gap-1">
              <Calendar className="h-4 w-4" />
              Application Deadline
            </label>
            <Input
              type="date"
              value={formData.application_deadline}
              onChange={(e) => handleInputChange('application_deadline', e.target.value)}
              min={new Date().toISOString().split('T')[0]}
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Posting...
              </>
            ) : (
              'Post Job'
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};
