import { serviceRoute } from '@/lib/auth/service';
import { catalogueQuestion, questionSchema } from '@/lib/shop/questions';

export const POST = serviceRoute(questionSchema, catalogueQuestion);
