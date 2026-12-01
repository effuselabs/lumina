'use client';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  BusinessFinancialModel,
  businessFinancialModelSchema,
  financialModelDescriptions,
} from '@/lib/validations/business';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { useForm } from 'react-hook-form';

interface FinancialModelStepProps {
  data: Partial<BusinessFinancialModel>;
  onNext: (data: BusinessFinancialModel) => void;
  onPrevious: () => void;
}

export function FinancialModelStep({
  data,
  onNext,
  onPrevious,
}: FinancialModelStepProps) {
  const form = useForm<
    z.input<typeof businessFinancialModelSchema>,
    unknown,
    BusinessFinancialModel
  >({
    resolver: zodResolver(businessFinancialModelSchema),
    defaultValues: {
      financialModel: data.financialModel || 'COMMISSION',
      currency: data.currency || 'USD',
    },
  });

  const handleSubmit = (formData: BusinessFinancialModel) => {
    onNext(formData);
  };

  const selectedModel = form.watch('financialModel');
  const modelInfo = selectedModel
    ? financialModelDescriptions[selectedModel]
    : null;

  return (
    <div className="mx-auto max-w-2xl">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
          <FormField
            control={form.control}
            name="financialModel"
            render={({ field }) => (
              <FormItem>
                <FormLabel>How do you pay your staff? *</FormLabel>
                <Select
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                >
                  <FormControl>
                    <SelectTrigger className="focus:ring-2 focus:ring-orange-500">
                      <SelectValue placeholder="Select a financial model" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {Object.entries(financialModelDescriptions).map(
                      ([key, model]) => (
                        <SelectItem key={key} value={key}>
                          {model.title}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {modelInfo && (
            <div className="border-line-warning bg-tint-warning rounded-lg border p-4">
              <h3 className="text-ink-warning mb-2 font-semibold">
                {modelInfo.title}
              </h3>
              <p className="text-ink-warning mb-3">{modelInfo.description}</p>
              <p className="text-ink-warning mb-3 text-sm italic">
                {modelInfo.example}
              </p>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <h4 className="text-ink-warning mb-1 font-medium">Pros:</h4>
                  <ul className="text-ink-warning space-y-1 text-sm">
                    {modelInfo.pros.map((pro, index) => (
                      <li key={index}>• {pro}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-ink-warning mb-1 font-medium">Cons:</h4>
                  <ul className="text-ink-warning space-y-1 text-sm">
                    {modelInfo.cons.map((con, index) => (
                      <li key={index}>• {con}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-between">
            <Button type="button" variant="outline" onClick={onPrevious}>
              Previous
            </Button>

            <Button
              type="submit"
              className="bg-linear-to-r/srgb from-orange-400 to-orange-500 hover:from-orange-500 hover:to-orange-600"
            >
              Continue
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
