import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateTaskDto } from './create-task.dto';

// ❌ Không cho phép update 'completed' qua route này
// Dùng route riêng: PATCH /tasks/:id/toggle-complete
export class UpdateTaskDto extends PartialType(
  OmitType(CreateTaskDto, [] as const)
) {
  // Tất cả fields từ CreateTaskDto đều optional
  // Nếu muốn loại bỏ field nào, thêm vào OmitType: ['completed']
}