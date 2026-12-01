import { Module, forwardRef } from '@nestjs/common';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { ChatGateway } from './chat.gateway';
import { AuthModule } from '../auth/auth.module';
import { FriendModule } from '../friend/friend.module';
import { ScreeningsModule } from '../screenings/screenings.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    FriendModule,
    forwardRef(() => ScreeningsModule),
  ],
  controllers: [ChatController],
  providers: [ChatGateway, ChatService],
  exports: [ChatService, ChatGateway],
})
export class ChatModule {}