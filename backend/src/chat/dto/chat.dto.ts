import { IsString, IsNotEmpty, MaxLength, IsUUID, } from 'class-validator';
import { Transform } from 'class-transformer';

export enum ChatErrorCode {
	// TODO: ban disabled until implementation decision
	// SENDER_BANNED = 'SENDER_BANNED',
	// RECEIVER_BANNED = 'RECEIVER_BANNED',
	NOT_FRIENDS = 'NOT_FRIENDS',
	NOT_ATTENDING = 'NOT_ATTENDING',
	SCREENING_NOT_FOUND = 'SCREENING_NOT_FOUND',
}

class baseMessageDto
{
	@Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
	@IsString()
	@IsNotEmpty()
	@MaxLength(500)
	content: string;
}

export class SendMessageDto extends baseMessageDto
{
	@IsUUID()
	@IsNotEmpty()
	receiverId: string;
}

export class SendGroupMessageDto extends baseMessageDto
{
	@IsUUID()
	@IsNotEmpty()
	screeningId: string;
}

export class JoinEventRoomDto
{
	@IsUUID()
	@IsNotEmpty()
	screeningId: string;
}