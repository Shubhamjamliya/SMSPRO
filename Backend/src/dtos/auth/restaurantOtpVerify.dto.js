import { z } from 'zod';
import { ValidationError } from '../../core/auth/errors.js';

const schema = z.object({
    phone: z
        .string()
        .min(8, 'Phone must be at least 8 digits')
        .max(15, 'Phone must be at most 15 digits'),
    otp: z
        .string()
        .min(4, 'OTP must be 4-6 digits')
        .max(6, 'OTP must be 4-6 digits')
        .optional(),
    // Phone OTP through Firebase: the client sends the Firebase ID token instead of the code.
    firebaseToken: z.string().min(20).max(4096).optional(),
    fcmToken: z.string().optional().nullable(),
    platform: z.enum(['web', 'mobile']).optional().default('web')
});

const schemaWithProof = schema.refine((v) => v.otp || v.firebaseToken, { message: 'OTP is required' });

export const validateRestaurantOtpVerifyDto = (body) => {
    const result = schemaWithProof.safeParse(body);
    if (!result.success) {
        throw new ValidationError(result.error.errors[0].message);
    }
    return result.data;
};
