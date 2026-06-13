import { useState, useEffect } from "react";
import { Plus, Trash2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { templatesApi } from "../api/templates";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from "../components/ui/card";

const templateSchema = z.object({
  template_name: z.string().min(2, "Name is required"),
  meta_template_name: z.string().min(2, "Meta Template Name is required"),
  message_body: z.string().min(5, "Template body is required"),
  language_code: z.string().min(2, "Language code is required").default("en"),
  header_image_url: z.string().optional().or(z.literal("")),
});

type TemplateForm = z.infer<typeof templateSchema>;

export default function Templates() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { register, handleSubmit, reset, formState: { errors } } = useForm<TemplateForm>({
    resolver: zodResolver(templateSchema),
  });

  const fetchTemplates = async () => {
    try {
      setIsLoading(true);
      const data = await templatesApi.getTemplates();
      setTemplates(data);
    } catch (error) {
      toast.error("Failed to fetch templates");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const onSubmit = async (data: TemplateForm) => {
    try {
      setIsSubmitting(true);
      await templatesApi.createTemplate(data);
      toast.success("Template created");
      setIsModalOpen(false);
      reset();
      fetchTemplates();
    } catch (error) {
      toast.error("Failed to create template");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this template?")) return;
    
    try {
      await templatesApi.deleteTemplate(id);
      toast.success("Template deleted");
      fetchTemplates();
    } catch (error) {
      toast.error("Failed to delete template");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Templates</h2>
          <p className="text-muted-foreground">Manage your WhatsApp message templates</p>
        </div>
        <Button onClick={() => setIsModalOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Create Template
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-64">Loading templates...</div>
      ) : templates.length === 0 ? (
        <Card className="flex flex-col items-center justify-center h-64 text-center p-6">
          <MessageSquare className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold">No templates yet</h3>
          <p className="text-muted-foreground mb-4 max-w-sm">
            Create your first WhatsApp template to start sending campaigns to your contacts.
          </p>
          <Button onClick={() => setIsModalOpen(true)}>Create Template</Button>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {templates.map((template) => (
            <Card key={template.id} className="flex flex-col">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <CardTitle>{template.template_name}</CardTitle>
                  <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-400 ring-1 ring-inset ring-emerald-500/20">
                    {template.language_code || "en"}
                  </span>
                </div>
                <CardDescription>Meta: {template.meta_template_name}</CardDescription>
              </CardHeader>
              <CardContent className="flex-1 space-y-3">
                {template.header_image_url && (
                  <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-gray-700 bg-zinc-900">
                    <img 
                      src={template.header_image_url} 
                      alt="Template header preview" 
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                )}
                <div className="bg-[#161616] p-3 rounded-lg border border-gray-700 text-sm whitespace-pre-wrap">
                  {template.message_body}
                </div>
              </CardContent>
              <CardFooter className="flex justify-between border-t p-4">
                <span className="text-xs text-muted-foreground">
                  {new Date(template.created_at).toLocaleDateString()}
                </span>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-destructive hover:bg-destructive/10"
                  onClick={() => handleDelete(template.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Basic Modal Implementation */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <Card className="relative z-50 w-full max-w-md rounded-2xl bg-[#222425] p-6 shadow-2xl border border-gray-700 mx-4">
            <CardHeader className="px-0 pt-0">
              <CardTitle>Create New Template</CardTitle>
              <CardDescription>
                Make sure the Meta Template Name exactly matches your approved template in WhatsApp Manager.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleSubmit(onSubmit)}>
              <CardContent className="space-y-4 px-0">
                <div className="space-y-2">
                  <Label htmlFor="template_name">Internal Name</Label>
                  <Input id="template_name" placeholder="Summer Promo 2026" className="bg-[#161616] border-gray-700" {...register("template_name")} />
                  {errors.template_name && <p className="text-xs text-destructive">{errors.template_name.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="meta_template_name">Meta Template Name</Label>
                  <Input id="meta_template_name" placeholder="summer_promo_2026" className="bg-[#161616] border-gray-700" {...register("meta_template_name")} />
                  {errors.meta_template_name && <p className="text-xs text-destructive">{errors.meta_template_name.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="language_code">Language Code</Label>
                  <select 
                    id="language_code"
                    className="flex h-10 w-full rounded-lg border border-gray-700 bg-[#161616] px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 text-white"
                    {...register("language_code")}
                    defaultValue="en"
                  >
                    <option value="en" className="bg-[#161616] text-white">English (en)</option>
                    <option value="en_US" className="bg-[#161616] text-white">English (US) (en_US)</option>
                    <option value="es" className="bg-[#161616] text-white">Spanish (es)</option>
                    <option value="pt_BR" className="bg-[#161616] text-white">Portuguese (pt_BR)</option>
                  </select>
                  {errors.language_code && <p className="text-xs text-destructive">{errors.language_code.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="header_image_url">Header Image URL (Optional)</Label>
                  <Input id="header_image_url" placeholder="https://example.com/image.jpg" className="bg-[#161616] border-gray-700 text-white" {...register("header_image_url")} />
                  {errors.header_image_url && <p className="text-xs text-destructive">{errors.header_image_url.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="message_body">Message Body</Label>
                  <textarea 
                    id="message_body"
                    className="flex min-h-[120px] w-full rounded-lg border border-gray-700 bg-[#161616] px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    placeholder="Hi {{1}}, check out our summer promo..."
                    {...register("message_body")}
                  />
                  {errors.message_body && <p className="text-xs text-destructive">{errors.message_body.message}</p>}
                </div>
              </CardContent>
              <CardFooter className="flex justify-end gap-2 border-t border-gray-700 pt-4 px-0 pb-0">
                <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Creating..." : "Create Template"}
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
