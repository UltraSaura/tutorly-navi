import { useInterfaceTranslation } from '@/i18n/useInterfaceTranslation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useChat } from "@/hooks/useChat";
import MessageList from "@/components/user/chat/MessageList";
import { useState } from "react";
import { 
  MessageCircle, 
  Book, 
  HelpCircle, 
  Mail, 
  Phone, 
  Clock,
  CheckCircle,
  AlertCircle,
  Info,
  History
} from "lucide-react";
import { PageMeta } from "@/components/seo/PageMeta";
import { buildConfiguredSupportChannels } from '@/services/supportChannels';

const SupportPage = () => {
  const ui = useInterfaceTranslation();
  const { filteredMessages } = useChat();
  const [showChatHistory, setShowChatHistory] = useState(false);

  const supportIcons = { chat: MessageCircle, email: Mail, phone: Phone };
  const supportCopy = {
    chat: [ui("Live Chat"), ui("Contact support through the configured chat service."), ui("Start Chat")],
    email: [ui("Email Support"), ui("Send a message to the configured support address."), ui("Send Email")],
    phone: [ui("Phone Support"), ui("Call the configured support number."), ui("Call Now")],
  };
  const contactMethods = buildConfiguredSupportChannels({
    email: import.meta.env.VITE_SUPPORT_EMAIL,
    phone: import.meta.env.VITE_SUPPORT_PHONE,
    chatUrl: import.meta.env.VITE_SUPPORT_CHAT_URL,
  }).map((channel) => ({
    icon: supportIcons[channel.kind],
    title: supportCopy[channel.kind][0],
    description: supportCopy[channel.kind][1],
    action: supportCopy[channel.kind][2],
    availability: ui("Available"),
    status: 'available',
    href: channel.href,
    external: channel.external,
  }));

  const faqItems = [
    {
      question: ui("How do I submit homework for AI tutoring?"),
      answer: ui("Navigate to the Tutor section and upload your homework documents or type your questions directly. Our AI will analyze and provide personalized explanations.")
    },
    {
      question: ui("How does the grading system work?"),
      answer: ui("Our AI evaluates your submissions based on accuracy, methodology, and understanding. You'll receive detailed feedback and suggestions for improvement.")
    },
    {
      question: ui("Can I track my learning progress?"),
      answer: ui("Yes! Visit the Dashboard to see your progress across subjects, skill mastery levels, and performance analytics.")
    },
    {
      question: ui("What subjects are supported?"),
      answer: ui("Stuwy supports mathematics, science, literature, history, and many other subjects. Our AI adapts to different academic levels and curricula.")
    },
    {
      question: ui("Is my data secure?"),
      answer: ui("Absolutely. We use enterprise-grade encryption and follow strict privacy policies to protect your academic data and personal information.")
    }
  ];

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'online':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'available':
        return <Info className="h-4 w-4 text-blue-500" />;
      case 'business-hours':
        return <Clock className="h-4 w-4 text-orange-500" />;
      default:
        return <AlertCircle className="h-4 w-4 text-gray-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'online':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'available':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
      case 'business-hours':
        return 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200';
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    }
  };

  return (
    <div className="space-y-8">
      <PageMeta title={ui("Support")} description={ui("Get help with Stuwy — find answers, contact support, and learn how to use the platform.")} />
      {/* Header */}
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{ui("Support Center")}</h1>
        <p className="text-muted-foreground">
          {ui("Get help with Stuwy AI and make the most of your learning experience")}
        </p>
      </div>

      {/* Quick Help Cards */}
      {contactMethods.length ? <div className="grid md:grid-cols-3 gap-6">
        {contactMethods.map((method, index) => (
          <Card key={index} className="relative overflow-hidden">
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <method.icon className="h-8 w-8 text-primary" />
                <div className="flex items-center gap-2">
                  {getStatusIcon(method.status)}
                  <Badge className={getStatusColor(method.status)}>
                    {method.availability}
                  </Badge>
                </div>
              </div>
              <CardTitle className="text-lg">{method.title}</CardTitle>
              <CardDescription>{method.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="w-full" variant="outline">
                <a href={method.href} target={method.external ? '_blank' : undefined} rel={method.external ? 'noopener noreferrer' : undefined}>{method.action}</a>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div> : <Card><CardContent className="py-6 text-sm text-muted-foreground">{ui("Support channels are not configured yet. Please check back soon.")}</CardContent></Card>}

      {/* Chat History Section */}
      <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20 border-blue-200 dark:border-blue-800">
        <CardHeader>
          <div className="flex items-center gap-2">
            <History className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            <CardTitle>{ui("Chat History")}</CardTitle>
          </div>
          <CardDescription>
            {ui("Review your previous conversations and interactions with the AI tutor")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Sheet open={showChatHistory} onOpenChange={setShowChatHistory}>
            <SheetTrigger asChild>
              <Button variant="outline" className="w-full sm:w-auto">
                <History className="mr-2 h-4 w-4" />
                {ui("View Chat History")}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[500px] sm:w-[600px]">
              <SheetHeader>
                <SheetTitle>{ui("Chat History")}</SheetTitle>
              </SheetHeader>
              <div className="h-full mt-6">
                <MessageList messages={filteredMessages} isLoading={false} />
              </div>
            </SheetContent>
          </Sheet>
        </CardContent>
      </Card>

      {/* FAQ Section */}
      <div id="faq" className="space-y-6">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-6 w-6 text-primary" />
          <h2 className="text-2xl font-bold">{ui("Frequently Asked Questions")}</h2>
        </div>
        
        <div className="grid gap-4">
          {faqItems.map((item, index) => (
            <Card key={index}>
              <CardHeader>
                <CardTitle className="text-lg">{item.question}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground leading-relaxed">{item.answer}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Documentation Link */}
      <Card className="bg-gradient-to-r from-primary/5 to-secondary/5 border-primary/20">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Book className="h-6 w-6 text-primary" />
            <CardTitle>{ui("Documentation & Guides")}</CardTitle>
          </div>
          <CardDescription>
            {ui("Explore our comprehensive documentation to learn about all features and capabilities")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <a href="#faq">
              <Book className="mr-2 h-4 w-4" />
              {ui("View Documentation")}
            </a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default SupportPage;
