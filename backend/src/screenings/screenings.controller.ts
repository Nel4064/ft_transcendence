<<<<<<< Updated upstream
import { Body, Controller, Delete, Get, Query, Param, ParseIntPipe, Post, Put, Req, UseGuards, NotFoundException, UseInterceptors, UploadedFiles, UseFilters, ParseUUIDPipe } from '@nestjs/common';
=======
import { Body, Controller, Delete, Get, Query, Param, ParseIntPipe, Post, Put, Req, UseGuards, NotFoundException, UseInterceptors, UploadedFiles, UseFilters, UsePipes, ValidationPipe } from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
>>>>>>> Stashed changes
import { ScreeningsService } from './screenings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '../generated/prisma/client.js';
import { fetchMovieTranslations } from 'src/utils/tmdb';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { screeningUploadOptions } from './screening-upload.config';
import { MulterErrorFilter } from '../users/multer-error.filter';
import { PickScreeningDto } from './dto/pick-screening.dto';

class UnpickParamsDto {
  @IsString()
  @MaxLength(20)
  showid!: string;
}

@Controller('screenings')
export class ScreeningsController {
  constructor(private readonly screenings: ScreeningsService) { }

  @Get()
  findAll() { return this.screenings.findAll(); }

  @UseGuards(JwtAuthGuard)
  @Get('translate')
  async translate(
    @Query('title') title: string,
    @Query('synopsis') synopsis = '',
  ) {
    if (!title) return { titleTranslations: null, synopsisTranslations: null };
    return fetchMovieTranslations(title, synopsis);
  }

  @UseGuards(JwtAuthGuard)
  @Get('my-rsvps')
  findAllWithRsvpInfo(@Req() req: AuthenticatedRequest) {
    return this.screenings.findAllWithRsvpInfo(req.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthenticatedRequest) {
    const screening = await this.screenings.findOne(id, req.user.userId);
    if (!screening) {
      throw new NotFoundException("Screening not found");
    }
    return screening;
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id/rsvp')
  addRsvp(@Param('id', ParseUUIDPipe) screeningId: string, @Req() req: AuthenticatedRequest) {
    // 对应 service 里需要新建一个 addRsvp 方法 (里面用 upsert)
    return this.screenings.addRsvp(req.user.userId, screeningId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id/rsvp')
  removeRsvp(@Param('id', ParseUUIDPipe) screeningId: string, @Req() req: AuthenticatedRequest) {
    return this.screenings.removeRsvp(req.user.userId, screeningId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Post()
  pick(@Req() req: AuthenticatedRequest, @Body() dto: PickScreeningDto) {
    return this.screenings.pick(dto.cineid, dto.showid, req.user.userId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Post(':id/files')
  @UseFilters(new MulterErrorFilter())
  @UseInterceptors(FileFieldsInterceptor(
    [{ name: 'poster', maxCount: 1 }, { name: 'attachment', maxCount: 10 }],
    screeningUploadOptions,
  ))
  uploadFiles(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: { poster?: Express.Multer.File[]; attachment?: Express.Multer.File[] },
  ) {
    return this.screenings.saveFiles(id, files);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Delete(':id/files/:kind')
  removeFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind') kind: string,
    @Query('url') url?: string,
  ) {
    return this.screenings.removeFile(id, kind, url);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Delete(':cineid/:showid')
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  unpick(
    @Req() req: AuthenticatedRequest,
    @Param('cineid', ParseIntPipe) cineid: number,
    @Param() params: UnpickParamsDto,
  ) {
    return this.screenings.unpick(cineid, params.showid, req.user.userId);
  }
}