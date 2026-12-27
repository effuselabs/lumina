'use client';

import {
  InvitationRequestError,
  inviteStylist,
} from '@/lib/staff/invitations-client';
import type { InvitationSent } from '@/lib/services/staff-invitations';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { zodResolver } from '@hookform/resolvers/zod';
import { DollarSign, Loader2, Mail, User } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from '@/lib/validations/browser-zod';
import { EmploymentCalculationPreview } from './employment-calculation-preview';
import { EmploymentTypeSelector } from './employment-type-selector';

const inviteSchema = z
  .object({
    email: z.string().email('Please enter a valid email address'),
    displayName: z.string().min(1, 'Display name is required').max(100),
    title: z.string().optional(),
    role: z.enum(['STAFF', 'MANAGER']).default('STAFF'),
    employmentType: z.enum(['COMMISSION', 'CHAIR_RENTAL', 'HYBRID']),
    commissionRate: z.number().min(0).max(100).optional(),
    chairRentalAmount: z.number().min(0).optional(),
    chairRentalPeriod: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']).optional(),
    baseSalary: z.number().min(0).optional(),
    message: z.string().optional(),
  })
  .refine(
    data => {
      if (data.employmentType === 'COMMISSION' && !data.commissionRate) {
        return false;
      }
      if (
        data.employmentType === 'CHAIR_RENTAL' &&
        (!data.chairRentalAmount || !data.chairRentalPeriod)
      ) {
        return false;
      }
      if (
        data.employmentType === 'HYBRID' &&
        (!data.commissionRate ||
          !data.chairRentalAmount ||
          !data.chairRentalPeriod)
      ) {
        return false;
      }
      return true;
    },
    {
      message:
        'Please complete all required fields for the selected employment type',
      path: ['employmentType'],
    }
  );

type InviteFormData = z.infer<typeof inviteSchema>;

interface StaffInviteDialogProps {
  businessId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Invited: whether the email went out, and the link if it didn't. */
  onInvited: (sent: InvitationSent) => void;
}

export function StaffInviteDialog({
  businessId,
  open,
  onOpenChange,
  onInvited,
}: StaffInviteDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [step, setStep] = useState<'details' | 'employment' | 'review'>(
    'details'
  );

  const form = useForm<z.input<typeof inviteSchema>, unknown, InviteFormData>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      email: '',
      displayName: '',
      title: '',
      role: 'STAFF',
      employmentType: 'COMMISSION',
      commissionRate: 50,
      chairRentalAmount: 100,
      chairRentalPeriod: 'WEEKLY',
      baseSalary: 0,
      message: '',
    },
  });

  const watchedValues = form.watch();

  const handleSubmit = async (data: InviteFormData) => {
    try {
      setIsSubmitting(true);

      const sent = await inviteStylist(businessId, data);

      form.reset();
      setStep('details');
      onOpenChange(false);
      onInvited(sent);
    } catch (error) {
      form.setError('root', {
        message:
          error instanceof InvitationRequestError
            ? error.message
            : 'The invitation wasn’t sent. Try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNext = async () => {
    if (step === 'details') {
      // Validate basic details
      const detailsValid = await form.trigger(['email', 'displayName', 'role']);
      if (detailsValid) {
        setStep('employment');
      }
    } else if (step === 'employment') {
      // Validate employment configuration
      const employmentValid = await form.trigger([
        'employmentType',
        'commissionRate',
        'chairRentalAmount',
        'chairRentalPeriod',
      ]);
      if (employmentValid) {
        setStep('review');
      }
    }
  };

  const handleBack = () => {
    if (step === 'employment') {
      setStep('details');
    } else if (step === 'review') {
      setStep('employment');
    }
  };

  const getEmploymentSummary = () => {
    const {
      employmentType,
      commissionRate,
      chairRentalAmount,
      chairRentalPeriod,
    } = watchedValues;

    switch (employmentType) {
      case 'COMMISSION':
        return `${commissionRate}% Commission`;
      case 'CHAIR_RENTAL':
        return `$${chairRentalAmount}/${chairRentalPeriod?.toLowerCase()}`;
      case 'HYBRID':
        return `${commissionRate}% Commission + $${chairRentalAmount}/${chairRentalPeriod?.toLowerCase()}`;
      default:
        return employmentType;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto [&>button]:text-gray-700 hover:[&>button]:bg-gray-100 hover:[&>button]:text-gray-900">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Invite Staff Member
          </DialogTitle>
          <DialogDescription>
            Send an invitation to join your team with their employment
            configuration.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-6"
          >
            {/* Step Indicator */}
            <div className="mb-6 flex items-center justify-center space-x-4">
              {['details', 'employment', 'review'].map((stepName, index) => (
                <div key={stepName} className="flex items-center">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full border-2 text-sm font-bold ${
                      step === stepName
                        ? 'border-blue-500 bg-blue-500 text-white'
                        : index <
                            ['details', 'employment', 'review'].indexOf(step)
                          ? 'border-green-500 bg-green-500 text-white'
                          : 'border-line-strong bg-surface text-ink-soft'
                    }`}
                  >
                    {index + 1}
                  </div>
                  {index < 2 && (
                    <div
                      className={`mx-3 h-1 w-16 rounded ${
                        index <
                        ['details', 'employment', 'review'].indexOf(step)
                          ? 'bg-green-500'
                          : 'bg-surface-dim'
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>

            {/* Step Labels */}
            <div className="mb-6 flex justify-center space-x-8">
              <span
                className={`text-sm font-medium ${step === 'details' ? 'text-blue-600' : 'text-ink-soft'}`}
              >
                Staff Details
              </span>
              <span
                className={`text-sm font-medium ${step === 'employment' ? 'text-blue-600' : 'text-ink-soft'}`}
              >
                Employment
              </span>
              <span
                className={`text-sm font-medium ${step === 'review' ? 'text-blue-600' : 'text-ink-soft'}`}
              >
                Review
              </span>
            </div>

            {/* Step 1: Basic Details */}
            {step === 'details' && (
              <div className="space-y-4">
                <Card className="border-line border shadow-xs">
                  <CardHeader className="border-line bg-surface-muted border-b">
                    <CardTitle className="text-ink-strong flex items-center gap-2">
                      <User className="h-5 w-5 text-blue-500" />
                      Staff Details
                    </CardTitle>
                    <CardDescription className="text-ink-soft">
                      Basic information about the new team member
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-ink-strong font-medium">
                            Email Address
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="staff@example.com"
                              {...field}
                              className="border-line-strong bg-surface text-ink-strong"
                            />
                          </FormControl>
                          <FormDescription className="text-ink-soft">
                            Where the invitation goes, and what they sign in
                            with
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="displayName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-ink-strong font-medium">
                            Display Name
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="John Smith"
                              {...field}
                              className="border-line-strong bg-surface text-ink-strong"
                            />
                          </FormControl>
                          <FormDescription className="text-ink-soft">
                            How this person's name will appear to clients
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="title"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-ink-strong font-medium">
                            Job Title (Optional)
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Senior Stylist"
                              {...field}
                              className="border-line-strong bg-surface text-ink-strong"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="role"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-ink-strong font-medium">
                            Business Role
                          </FormLabel>
                          <Select
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                          >
                            <FormControl>
                              <SelectTrigger className="border-line-strong bg-surface text-ink-strong">
                                <SelectValue
                                  placeholder="Select role"
                                  className="text-ink-strong"
                                />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent className="border-line bg-surface border shadow-lg">
                              <SelectItem
                                value="STAFF"
                                className="text-ink-strong hover:bg-surface-sunken"
                              >
                                Staff Member
                              </SelectItem>
                              <SelectItem
                                value="MANAGER"
                                className="text-ink-strong hover:bg-surface-sunken"
                              >
                                Manager
                              </SelectItem>
                            </SelectContent>
                          </Select>
                          <FormDescription className="text-ink-soft">
                            Managers can invite other staff and manage business
                            settings
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Step 2: Employment Configuration */}
            {step === 'employment' && (
              <div className="space-y-4">
                <Card className="border-line border shadow-xs">
                  <CardHeader className="border-line bg-surface-muted border-b">
                    <CardTitle className="text-ink-strong flex items-center gap-2">
                      <DollarSign className="h-5 w-5 text-green-500" />
                      Employment Configuration
                    </CardTitle>
                    <CardDescription className="text-ink-soft font-medium">
                      Set up how this staff member will be compensated
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-8 p-6">
                    <FormField
                      control={form.control}
                      name="employmentType"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-ink-strong text-base font-medium">
                            Employment Type
                          </FormLabel>
                          <FormControl>
                            <EmploymentTypeSelector
                              value={field.value}
                              onChange={field.onChange}
                              onSelect={field.onChange}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {/* Commission Rate */}
                    {(watchedValues.employmentType === 'COMMISSION' ||
                      watchedValues.employmentType === 'HYBRID') && (
                      <FormField
                        control={form.control}
                        name="commissionRate"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-ink-strong text-base font-medium">
                              Commission Rate (%)
                            </FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                max="100"
                                step="0.1"
                                placeholder="50"
                                {...field}
                                onChange={e =>
                                  field.onChange(
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="border-line-strong bg-surface text-ink-strong"
                              />
                            </FormControl>
                            <FormDescription className="text-ink-soft font-medium">
                              Percentage of service revenue the staff member
                              earns
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {/* Chair Rental */}
                    {(watchedValues.employmentType === 'CHAIR_RENTAL' ||
                      watchedValues.employmentType === 'HYBRID') && (
                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="chairRentalAmount"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-ink-strong text-base font-medium">
                                Rental Amount ($)
                              </FormLabel>
                              <FormControl>
                                <Input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="100"
                                  {...field}
                                  onChange={e =>
                                    field.onChange(
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className="border-line-strong bg-surface text-ink-strong"
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="chairRentalPeriod"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-ink-strong text-base font-medium">
                                Rental Period
                              </FormLabel>
                              <Select
                                onValueChange={field.onChange}
                                defaultValue={field.value}
                              >
                                <FormControl>
                                  <SelectTrigger className="border-line-strong bg-surface text-ink-strong">
                                    <SelectValue placeholder="Select period" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="DAILY">Daily</SelectItem>
                                  <SelectItem value="WEEKLY">Weekly</SelectItem>
                                  <SelectItem value="MONTHLY">
                                    Monthly
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    )}

                    {/* Base Salary (Optional) */}
                    {watchedValues.employmentType === 'COMMISSION' && (
                      <FormField
                        control={form.control}
                        name="baseSalary"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-ink-strong text-base font-medium">
                              Base Salary (Optional)
                            </FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0"
                                {...field}
                                onChange={e =>
                                  field.onChange(
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="border-line-strong bg-surface text-ink-strong"
                              />
                            </FormControl>
                            <FormDescription className="text-ink-soft font-medium">
                              Guaranteed minimum earnings per pay period
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    )}

                    {/* Calculation Preview */}
                    <EmploymentCalculationPreview
                      employmentType={watchedValues.employmentType}
                      commissionRate={watchedValues.commissionRate}
                      chairRentalAmount={watchedValues.chairRentalAmount}
                      chairRentalPeriod={watchedValues.chairRentalPeriod}
                      baseSalary={watchedValues.baseSalary}
                    />
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Step 3: Review */}
            {step === 'review' && (
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Review Invitation</CardTitle>
                    <CardDescription>
                      Please review the details before sending the invitation
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <h4 className="text-ink text-sm font-medium">
                          Staff Member
                        </h4>
                        <p className="font-semibold">
                          {watchedValues.displayName}
                        </p>
                        <p className="text-ink-soft text-sm">
                          {watchedValues.email}
                        </p>
                        {watchedValues.title && (
                          <p className="text-ink-soft text-sm">
                            {watchedValues.title}
                          </p>
                        )}
                      </div>
                      <div>
                        <h4 className="text-ink text-sm font-medium">
                          Role & Employment
                        </h4>
                        <Badge variant="outline" className="mb-2">
                          {watchedValues.role}
                        </Badge>
                        <p className="text-sm">{getEmploymentSummary()}</p>
                      </div>
                    </div>

                    <FormField
                      control={form.control}
                      name="message"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Personal Message (Optional)</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Welcome to the team! We're excited to have you join us..."
                              className="min-h-[100px]"
                              {...field}
                            />
                          </FormControl>
                          <FormDescription>
                            They see it with the invitation, and again when they
                            join
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Form Errors */}
            {form.formState.errors.root && (
              <div className="border-line-error bg-tint-error rounded-md border p-4">
                <p className="text-ink-error text-sm">
                  {form.formState.errors.root.message}
                </p>
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="border-line flex justify-between border-t pt-6">
              <Button
                type="button"
                variant="outline"
                onClick={handleBack}
                disabled={step === 'details'}
                className="border-line-strong text-ink hover:bg-surface-muted px-6 py-2"
              >
                Back
              </Button>

              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  className="border-line-strong text-ink hover:bg-surface-muted px-6 py-2"
                >
                  Cancel
                </Button>

                {/*
                 * Two keys, two buttons. Without them React turned the one
                 * into the other during the click on Next, which then
                 * submitted: the invitation went out before the review.
                 */}
                {step !== 'review' ? (
                  <Button
                    key="next"
                    type="button"
                    onClick={handleNext}
                    className="bg-blue-500 px-6 py-2 font-medium text-white hover:bg-blue-600"
                  >
                    Next
                  </Button>
                ) : (
                  <Button
                    key="send"
                    type="submit"
                    disabled={isSubmitting}
                    className="bg-green-500 px-6 py-2 font-medium text-white hover:bg-green-600 disabled:opacity-50"
                  >
                    {isSubmitting && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    Send invitation
                  </Button>
                )}
              </div>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
