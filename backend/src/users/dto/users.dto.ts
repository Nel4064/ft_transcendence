import { IsJWT } from 'class-validator';

// Body of POST /users/delete-confirm: the token from the email link
export class ConfirmDeletionDto {
  @IsJWT({ message: 'Invalid or expired deletion link' })
  token: string;
}
