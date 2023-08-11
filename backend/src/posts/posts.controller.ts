import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PostsService } from './posts.service';
import { FeedQueryDto, SearchQueryDto } from './dto/feed-query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../auth/entities/user.entity';

@ApiTags('posts')
@Controller('posts')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Get()
  @ApiOperation({ summary: 'Get aggregated feed for current user' })
  getFeed(@CurrentUser() user: User, @Query() query: FeedQueryDto) {
    return this.postsService.getFeed(user.id, query);
  }

  @Get('search')
  @ApiOperation({ summary: 'Search posts' })
  search(@CurrentUser() user: User, @Query() query: SearchQueryDto) {
    return this.postsService.searchPosts(user.id, query);
  }
}
